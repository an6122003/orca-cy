import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import { makeTestBot } from '../../shared/bots/bot.test-fixture'
import type { Automation } from '../../shared/automations/automation-definition'
import { _resetSecretStoreForTests, setSecretStore } from '../../shared/secure-storage/secret-store'
import { clonedSchedules, createBotClone, type BotCloneCreateDeps } from './bot-clone-create'
import type { BotOrigin } from './bot-controller'
import { botHomeFolder, localBotHomeFilesystem, writeBotHome } from './bot-home'
import {
  commitBotToolOAuth,
  newBotToolCredentialId,
  readBotToolCredential,
  readBotToolOAuth,
  useBotToolCredentialsRoot
} from './bot-tool-credentials'
import { changeBotToolServers, readBotToolServers } from './bot-tools-file'

let root: string
let source: Bot
let made: { bot: Bot; origin?: BotOrigin } | null
let deps: BotCloneCreateDeps

const home = (bot: Bot): string => botHomeFolder(bot, root)
const read = (bot: Bot, ...path: string[]): string => readFileSync(join(home(bot), ...path), 'utf8')

function write(bot: Bot, path: string, text: string): void {
  const file = join(home(bot), ...path.split('/'))
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, text)
}

function schedule(id: string, overrides: Partial<Automation> = {}): Automation {
  return {
    id,
    name: id,
    prompt: `Do ${id}`,
    precheck: null,
    agentId: 'claude',
    bot: { botId: source.id, runsIn: 'new', resultsTo: 'chat' },
    projectId: '',
    executionTargetType: 'local',
    executionTargetId: 'local',
    schedulerOwner: 'local_host_service',
    workspaceMode: 'existing',
    workspaceId: null,
    baseBranch: null,
    reuseSession: false,
    timezone: 'UTC',
    rrule: 'FREQ=DAILY',
    dtstart: 1,
    enabled: true,
    nextRunAt: 1,
    missedRunPolicy: 'run_once_within_grace',
    missedRunGraceMinutes: 10,
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  }
}

const clone = (cloneFrom: { memory?: true } = {}): Promise<Bot> =>
  createBotClone(deps, { name: 'Turt 2', cloneFrom: { botId: source.id, ...cloneFrom } })

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'orca-bot-clone-'))
  useBotToolCredentialsRoot(join(root, 'credentials'))
  setSecretStore({
    isEncryptionAvailable: () => true,
    encryptString: (text) => Buffer.from(`sealed(${text})`, 'utf8'),
    decryptString: (cipher) => cipher.toString('utf8').replace(/^sealed\((.*)\)$/, '$1'),
    describeProtectionGap: () => null
  })
  made = null
  source = makeTestBot({ id: 'source', name: 'Turt', folder: 'turt' })
  await localBotHomeFilesystem.makeDirectory(home(source))
  await writeBotHome(localBotHomeFilesystem, home(source), source)
  write(source, 'SOUL.md', '# Turt\n\nI look after the shop.\n')
  deps = {
    filesystem: localBotHomeFilesystem,
    botsRoot: () => root,
    automations: () => [],
    createPausedSchedule: vi.fn(async () => {}),
    bots: {
      list: () => [source],
      create: async (input, origin) => {
        const bot = {
          ...makeTestBot({ id: 'copy', name: input.name, folder: 'turt-2', firstRun: true }),
          ...origin
        }
        await localBotHomeFilesystem.makeDirectory(home(bot))
        await writeBotHome(localBotHomeFilesystem, home(bot), bot)
        made = { bot, origin }
        return bot
      },
      delete: vi.fn(async () => ({ deleted: true })),
      readAvatarImage: async () => null,
      setAvatarImage: vi.fn()
    }
  }
})

afterEach(() => {
  useBotToolCredentialsRoot(null)
  _resetSecretStoreForTests()
  rmSync(root, { recursive: true, force: true })
})

describe('duplicating a bot', () => {
  it('keeps its instructions under the new name and skips the setup questions', async () => {
    const bot = await clone()
    expect(read(bot, 'SOUL.md')).toBe('# Turt 2\n\nI look after the shop.\n')
    expect(bot.firstRun).toBeUndefined()
  })

  it('runs the usual setup when the original was never set up', async () => {
    write(source, 'SOUL.md', '# Turt\n')
    const bot = await clone()
    expect(bot.firstRun).toBe(true)
    expect(read(bot, 'SOUL.md')).toContain('Turt 2')
  })

  it('leaves out who can reach it, its secrets and its chats', async () => {
    source = {
      ...source,
      itemsStale: 14,
      google: true,
      lookAround: { on: false, every: 'mornings', weekdaysOnly: true, focus: 'orders', since: 1 },
      members: [{ id: 'U1', name: 'Amy' }],
      shares: undefined,
      slack: { appId: 'A1', teamId: 'T1' },
      projectSecretGrants: ['TOKEN'],
      chatSessionId: 'chat-1'
    }
    await clone()
    expect(made?.origin).toMatchObject({
      itemsStale: 14,
      google: true,
      lookAround: { on: false, every: 'mornings', focus: 'orders' }
    })
    expect(made?.origin?.lookAround?.since).not.toBe(1)
    for (const kept of ['members', 'shares', 'slack', 'projectSecretGrants', 'chatSessionId']) {
      expect(made?.origin).not.toHaveProperty(kept)
    }
  })

  it('copies its memory only when asked', async () => {
    write(source, 'MEMORY.md', '# Memory\n\n- Closes at 6.\n')
    write(source, 'memory/orders.md', 'Orders\n')
    const plain = await clone()
    expect(read(plain, 'MEMORY.md')).not.toContain('Closes at 6.')
    rmSync(home(plain), { recursive: true })

    const bot = await clone({ memory: true })
    expect(read(bot, 'MEMORY.md')).toContain('Closes at 6.')
    expect(read(bot, 'memory', 'orders.md')).toBe('Orders\n')
  })

  it.skipIf(process.platform === 'win32')(
    'copies skill folders, keeps linked skills linked, and brings in ones kept in an agent’s folder',
    async () => {
      const shared = join(root, 'shared-skill')
      mkdirSync(shared)
      write(source, 'skills/orders/SKILL.md', 'Orders skill')
      await localBotHomeFilesystem.makeDirectory(join(home(source), '.claude', 'skills'))
      write(source, '.claude/skills/older/SKILL.md', 'Older skill')
      symlinkSync(shared, join(home(source), 'skills', 'shared'))

      const bot = await clone()
      expect(read(bot, 'skills', 'orders', 'SKILL.md')).toBe('Orders skill')
      expect(read(bot, 'skills', 'older', 'SKILL.md')).toBe('Older skill')
      expect(readlinkSync(join(home(bot), 'skills', 'shared'))).toBe(shared)
      // Linked for its agent already, so Settings lists them before its first chat.
      expect(read(bot, '.claude', 'skills', 'orders', 'SKILL.md')).toBe('Orders skill')
    }
  )

  it('copies saved tool keys under ids of its own and leaves sign-ins signed out', async () => {
    const signIn = newBotToolCredentialId()
    await changeBotToolServers(
      home(source),
      () => [
        { name: 'keyed', url: 'https://keyed.example/mcp', headers: { Authorization: 'fake-key' } },
        { name: 'signed', url: 'https://signed.example/mcp', credential: signIn },
        { name: 'local', command: 'local-tool', args: ['--serve'] }
      ],
      undefined,
      undefined,
      new Map([[signIn, { url: 'https://signed.example/mcp', signIn: true as const }]])
    )
    commitBotToolOAuth(home(source), signIn, (current) =>
      current ? { ...current, record: { ...current.record, clientId: 'client' } } : undefined
    )
    const [before] = await readBotToolServers(home(source))

    const bot = await clone()
    const [keyed, signed, local] = await readBotToolServers(home(bot))
    const idOf = (server: typeof keyed) =>
      server && 'url' in server ? (server.credential ?? '') : ''
    expect(idOf(keyed)).not.toBe(idOf(before))
    expect(readBotToolCredential(home(bot), idOf(keyed))?.headers).toEqual({
      Authorization: 'fake-key'
    })
    expect(idOf(signed)).not.toBe(signIn)
    expect(readBotToolOAuth(home(bot), idOf(signed))?.record).toEqual({
      resource: 'https://signed.example/mcp'
    })
    expect(local).toEqual({ name: 'local', command: 'local-tool', args: ['--serve'] })
  })

  it('copies the owner’s schedules, answering in its own chat', () => {
    const copied = clonedSchedules(
      [
        schedule('digest', {
          bot: {
            botId: source.id,
            runsIn: 'chat',
            chat: { sessionId: 's1' },
            resultsTo: { channel: 'C1' }
          }
        }),
        schedule('teammate', {
          bot: { botId: source.id, runsIn: 'new', resultsTo: 'chat', home: 'amy' }
        }),
        schedule('other-bot', { bot: { botId: 'other', runsIn: 'new', resultsTo: 'chat' } })
      ],
      source.id
    )
    expect(copied).toEqual([
      {
        name: 'digest',
        prompt: 'Do digest',
        rrule: 'FREQ=DAILY',
        target: { runsIn: 'new', resultsTo: 'chat' }
      }
    ])
  })

  it('deletes the half-made copy when a step fails', async () => {
    deps.automations = () => [schedule('digest')]
    deps.createPausedSchedule = async () => {
      throw new Error('disk full')
    }
    await expect(clone()).rejects.toThrow('disk full')
    expect(deps.bots.delete).toHaveBeenCalledWith({ botId: 'copy', deleteFolder: true })
  })
})
