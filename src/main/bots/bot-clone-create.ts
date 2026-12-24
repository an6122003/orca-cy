// Duplicate a bot: a new bot made the normal way, then given the original's SOUL.md, skills, tools,
// schedules (turned off) and the settings New bot doesn't ask for; its memory only when asked. Its chats,
// items, connected apps and who can ask stay with the original.
import { cp, lstat, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { isStarterSoul } from '../../shared/bot-soul'
import type { Bot } from '../../shared/bot-types'
import type { AutomationBotTarget } from '../../shared/automation-bot-target'
import type { Automation } from '../../shared/automations/automation-definition'
import { clonedBotSettings, clonedBotSoul } from '../../shared/bots/bot-clone'
import { BOT_AGENT_SKILLS_FOLDERS, BOT_OWN_SKILLS_FOLDER } from '../../shared/bots/bot-package'
import type { BotCreateParams } from '../../shared/rpc-contract/bots-params'
import type { BotController } from './bot-controller'
import { botHomeFolder } from './bot-home'
import { linkBotOwnSkills } from './bot-own-skills'
import { orDeleteBot, type BotPackageApplyDeps, type BotPackageSchedule } from './bot-package-apply'
import { newBotToolCredentialId } from './bot-tool-credentials'
import { readBotToolCredentialsReader } from './bot-tool-credentials-async'
import {
  botToolEntries,
  changeBotToolEntries,
  readBotToolsSnapshot,
  type BotToolNewCredential
} from './bot-tools-file'

export type BotCloneCreateParams = BotCreateParams & {
  cloneFrom: NonNullable<BotCreateParams['cloneFrom']>
}

export type BotCloneCreateDeps = BotPackageApplyDeps & {
  bots: Pick<BotController, 'create' | 'delete' | 'list' | 'readAvatarImage' | 'setAvatarImage'>
  automations: () => readonly Automation[]
}

/** The owner's words for the bot outside SOUL.md, for sessions opened in its folder. */
const LOCAL_INSTRUCTIONS_FILE = 'CLAUDE.local.md'

/** Copies a file or folder that may hold links. The homes sit side by side, so a relative link means the
 *  same from the copy; Windows may refuse to make one, so there the copy holds what it leads to. */
const copyTree = (from: string, to: string): Promise<void> =>
  cp(from, to, {
    recursive: true,
    ...(process.platform === 'win32' ? { dereference: true } : { verbatimSymlinks: true })
  })

const entriesOf = async (folder: string): Promise<string[]> =>
  (await readdir(folder).catch(() => [])).filter((name) => !name.startsWith('.'))

/** Every skill the original's own folders hold, into the copy's skills/, which each agent reads. */
async function copySkills(from: string, to: string): Promise<void> {
  const skills = new Map(
    (await entriesOf(join(from, BOT_OWN_SKILLS_FOLDER))).map((name) => [
      name,
      join(from, BOT_OWN_SKILLS_FOLDER, name)
    ])
  )
  for (const agentFolder of Object.values(BOT_AGENT_SKILLS_FOLDERS)) {
    const folder = join(from, ...agentFolder.split('/'))
    // Usually one link to skills/; an older home has a real folder, with skills of its own in it.
    if (!(await lstat(folder).catch(() => null))?.isDirectory()) {
      continue
    }
    for (const name of await entriesOf(folder)) {
      if (!skills.has(name)) {
        skills.set(name, join(folder, name))
      }
    }
  }
  for (const [name, path] of skills) {
    await copyTree(path, join(to, BOT_OWN_SKILLS_FOLDER, name))
  }
}

/** The original's tools with their saved keys. An app Orca signs in to starts signed out: two bots can't
 *  refresh one sign-in. */
async function copyTools(from: string, to: string): Promise<void> {
  const entries = botToolEntries(await readBotToolsSnapshot(from))
  if (entries.length === 0) {
    return
  }
  const saved = await readBotToolCredentialsReader(
    from,
    entries.map(({ server }) => server)
  )
  const credentials = new Map<string, BotToolNewCredential>()
  const copied = entries.map(({ server, extras }) => {
    if (!('url' in server) || !server.credential) {
      return { server, extras }
    }
    const credential = newBotToolCredentialId()
    credentials.set(
      credential,
      saved.credential(server.credential) ?? { url: server.url, signIn: true }
    )
    return { server: { ...server, credential }, extras }
  })
  await changeBotToolEntries(to, () => copied, { credentials })
}

/** Where a copied schedule runs and answers: as the original's, but never in a chat, channel or issue of
 *  the original's. */
function clonedTarget({
  runsIn,
  chat,
  resultsTo,
  letBotReact,
  agentSetup
}: AutomationBotTarget): BotPackageSchedule['target'] {
  return {
    runsIn: chat ? 'new' : runsIn,
    resultsTo: resultsTo === 'none' ? 'none' : 'chat',
    ...(letBotReact === undefined ? {} : { letBotReact }),
    ...(agentSetup ? { agentSetup } : {})
  }
}

/** The owner's own schedules for the bot; events need its connected apps, which the copy doesn't have. */
export function clonedSchedules(
  automations: readonly Automation[],
  botId: string
): BotPackageSchedule[] {
  return automations.flatMap(({ bot, on, once, name, prompt, rrule, precheck, ...automation }) =>
    bot?.botId !== botId || bot.home || once || on?.length
      ? []
      : [
          {
            name,
            prompt,
            rrule,
            ...(automation.timezoneExplicit ? { timezone: automation.timezone } : {}),
            ...(precheck ? { precheck } : {}),
            target: clonedTarget(bot)
          }
        ]
  )
}

export async function createBotClone(
  deps: BotCloneCreateDeps,
  input: BotCloneCreateParams
): Promise<Bot> {
  const { cloneFrom, ...params } = input
  const source = deps.bots.list().find((bot) => bot.id === cloneFrom.botId)
  if (!source) {
    throw new Error('The bot to copy is gone.')
  }
  const from = botHomeFolder(source, deps.botsRoot())
  const soul = await deps.filesystem.readText(join(from, 'SOUL.md'))
  const knowsItself = soul !== null && !isStarterSoul(soul)
  const bot = await deps.bots.create(params, {
    ...clonedBotSettings(source, Date.now()),
    // It already knows who it is, so its first chat starts with the owner, not with setup questions.
    ...(knowsItself ? { firstRun: undefined } : {})
  })
  return orDeleteBot(deps.bots, bot, async () => {
    const to = botHomeFolder(bot, deps.botsRoot())
    if (knowsItself) {
      await deps.filesystem.writeText(
        join(to, 'SOUL.md'),
        clonedBotSoul(soul, source.name, bot.name)
      )
    }
    const texts = [LOCAL_INSTRUCTIONS_FILE, ...(cloneFrom.memory ? ['MEMORY.md'] : [])]
    for (const file of texts) {
      const text = await deps.filesystem.readText(join(from, file))
      if (text !== null) {
        await deps.filesystem.writeText(join(to, file), text)
      }
    }
    if (cloneFrom.memory) {
      for (const name of await entriesOf(join(from, 'memory'))) {
        await copyTree(join(from, 'memory', name), join(to, 'memory', name))
      }
    }
    await copySkills(from, to)
    // Each chat links them as it starts; linked now, Settings lists them before the first one.
    await linkBotOwnSkills(to, { agent: bot.agent }).catch(() => {})
    await copyTools(from, to)
    for (const schedule of clonedSchedules(deps.automations(), source.id)) {
      await deps.createPausedSchedule(bot, schedule)
    }
    const picture = cloneFrom.picture ? await deps.bots.readAvatarImage(source.id) : null
    return picture ? deps.bots.setAvatarImage(bot.id, picture) : bot
  })
}
