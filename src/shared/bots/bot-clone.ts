// Duplicating a bot: which of its settings a copy starts with. Who may reach a bot, or act for it, stays
// with the original: the apps people message it in, Who can ask, its shares and approved project secrets.
import { isUploadAvatar } from '../bot-avatar'
import type { BotCreateParams } from '../rpc-contract/bots-params'
import type { Bot } from './bot-record-schemas'

type SettingsNewBotLacks = Pick<
  Bot,
  | 'notifications'
  | 'google'
  | 'googleAccounts'
  | 'hostMcpServers'
  | 'skillProjects'
  | 'lookAround'
  | 'tidyUp'
  | 'itemsStale'
>

/** `firstRun` is cleared by a copy that already knows who it is. */
export type ClonedBotSettings = Partial<SettingsNewBotLacks & Pick<Bot, 'firstRun'>>

/** The settings New bot doesn't ask for, as the host copies them. */
export function clonedBotSettings(source: SettingsNewBotLacks, now: number): ClonedBotSettings {
  const { google, googleAccounts, hostMcpServers, skillProjects } = source
  const { lookAround, tidyUp, itemsStale } = source
  return {
    notifications: source.notifications,
    ...(google === undefined ? {} : { google }),
    ...(googleAccounts === undefined ? {} : { googleAccounts }),
    ...(hostMcpServers === undefined ? {} : { hostMcpServers }),
    ...(skillProjects === undefined ? {} : { skillProjects }),
    // Neither catches up on a time from before the copy existed.
    ...(lookAround === undefined ? {} : { lookAround: { ...lookAround, since: now } }),
    ...(tidyUp === undefined ? {} : { tidyUp: { ...tidyUp, since: now } }),
    ...(itemsStale === undefined ? {} : { itemsStale })
  }
}

/** The original's SOUL.md for its copy: a heading that is the original's name takes the copy's. */
export function clonedBotSoul(soul: string, from: string, to: string): string {
  const [first = '', ...rest] = soul.split('\n')
  return first.trim() === `# ${from}` ? [`# ${to}`, ...rest].join('\n') : soul
}

/** What a client that shows only some of New bot's fields sends for the rest, so a copy made there
 *  starts as the original. */
export function cloneCreateParams(
  source: Pick<Bot, 'id' | 'avatar'> & { projectId?: string },
  options: { memory: boolean; picture: boolean }
): Pick<BotCreateParams, 'cloneFrom' | 'projectId'> {
  return {
    ...(source.projectId ? { projectId: source.projectId } : {}),
    cloneFrom: {
      botId: source.id,
      ...(options.memory ? { memory: true } : {}),
      ...(options.picture && isUploadAvatar(source.avatar) ? { picture: true } : {})
    }
  }
}
