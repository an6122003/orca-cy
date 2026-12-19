import { describe, expect, it } from 'vitest'
import type {
  AgentListStatus,
  AgentListVerdict
} from '../../shared/agent-status/presentation/agent-list-status'
import type { ConnectorAccessRequest } from '../../shared/connector-bot-access-contract'
import {
  actionPillItemOf,
  countActionPillItems,
  listActionPillEntries,
  paneRevision,
  type ActionPillBot,
  type ActionPillDescribe,
  type ActionPillFilter,
  type ActionPillSources
} from './action-pill-items'

function verdict(status: AgentListStatus, sortAt: number, title: string): AgentListVerdict {
  return { listed: true, status, unread: false, clearable: false, sortAt, title }
}

const helper: ActionPillBot = {
  id: 'bot-1',
  name: 'Helper',
  folderWorkspaceId: 'folder-1',
  chatSessionId: 'chat-1',
  avatar: 'mascot:D1',
  avatarColor: '#8ab4f8'
}
const scout: ActionPillBot = { ...helper, id: 'bot-2', name: 'Scout', avatar: null }

const sources: ActionPillSources = {
  verdicts: {
    'pane-working': verdict('working', 9, 'Busy'),
    'pane-permission': verdict('permission', 5, 'Wants to run a command'),
    'pane-waiting-old': verdict('waiting', 1, 'Older question'),
    'pane-waiting-new': verdict('waiting', 7, 'Newer question'),
    'pane-done': verdict('done', 3, 'Finished'),
    'pane-unlisted': { listed: false }
  },
  botCounts: { 'bot-1': 2, 'bot-2': 3, 'bot-gone': 4 },
  bots: [helper, scout]
}

function request(requestId: string, botId: string): ConnectorAccessRequest {
  return {
    requestId,
    botId,
    source: 'slack',
    workspaceId: 'T1',
    workspaceName: 'Acme',
    requester: { id: 'U1', name: 'A teammate', handle: 'mate', detail: '' },
    createdAt: 40,
    expiresAt: 50
  }
}

const items = new Map([
  [
    'bot-1',
    [
      { uid: 'u1', label: '#12', title: 'Pick a name', chatTitle: 'Launch', since: 30 },
      { uid: 'u2', label: '#13', title: 'Approve the copy', chatTitle: null, since: 20 }
    ]
  ],
  ['bot-2', null]
])

const describeAll: ActionPillDescribe = {
  face: (bot) => ({
    name: bot.name,
    avatar: bot.avatar,
    avatarColor: bot.avatarColor ?? null,
    avatarOutfit: null,
    picture: null
  }),
  agent: () => ({ who: { kind: 'agent', agentType: 'claude' }, place: 'orca · main' })
}

const SHOW_ALL: ActionPillFilter = {
  judge: () => ({ liveness: 'live', dismiss: 'dismiss' }),
  hidden: () => false
}

describe('action pill items', () => {
  it('counts what Needs you counts: waiting panes, known bots, access requests', () => {
    expect(countActionPillItems(sources, 1, SHOW_ALL)).toBe(3 + 2 + 3 + 1)
    expect(
      countActionPillItems({ verdicts: undefined, botCounts: {}, bots: [] }, 0, SHOW_ALL)
    ).toBe(0)
  })

  it('leaves out a pane whose wait is over, and keeps one it cannot confirm as expired', () => {
    const filter: ActionPillFilter = {
      judge: (paneKey) =>
        paneKey === 'pane-waiting-old'
          ? { liveness: 'expired', dismiss: 'dismiss' }
          : paneKey === 'pane-permission'
            ? { liveness: 'unverified', dismiss: 'clear' }
            : { liveness: 'live', dismiss: 'cancel-request' },
      hidden: () => false
    }
    expect(countActionPillItems(sources, 0, filter)).toBe(2 + 2 + 3)
    const lines = listActionPillEntries(sources, [], items, filter).map((entry) =>
      actionPillItemOf(entry, describeAll)
    )
    expect(lines.map((line) => line.id)).not.toContain('agent:pane-waiting-old')
    expect(lines.find((line) => line.id === 'agent:pane-permission')).toMatchObject({
      dismiss: 'clear',
      expired: true
    })
    expect(lines[0]).toMatchObject({ id: 'agent:pane-waiting-new', dismiss: 'cancel-request' })
    expect(lines[0]).not.toHaveProperty('expired')
  })

  it('leaves out what was hidden here until it changes', () => {
    const hides = new Set([
      `agent:pane-waiting-new|${paneRevision({ status: 'waiting', sortAt: 7 })}`,
      'bot:bot-2|3'
    ])
    const filter: ActionPillFilter = {
      ...SHOW_ALL,
      hidden: (key, revision) => hides.has(`${key}|${revision}`)
    }
    expect(countActionPillItems(sources, 0, filter)).toBe(2 + 2)
    expect(listActionPillEntries(sources, [], items, filter).map((entry) => entry.id)).toEqual([
      'agent:pane-waiting-old',
      'agent:pane-permission',
      'bot:bot-1:u1',
      'bot:bot-1:u2'
    ])
    // A new wait in the same pane, or another item for the bot, shows again.
    const moved: ActionPillSources = {
      ...sources,
      verdicts: { ...sources.verdicts, 'pane-waiting-new': verdict('waiting', 8, 'Again') },
      botCounts: { ...sources.botCounts, 'bot-2': 4 }
    }
    expect(countActionPillItems(moved, 0, filter)).toBe(3 + 2 + 4)
  })

  it('offers each kind the way out its own Orca view offers', () => {
    const lines = listActionPillEntries(
      sources,
      [{ request: request('req-1', 'bot-1'), person: 'A teammate' }],
      items,
      SHOW_ALL
    ).map((entry) => actionPillItemOf(entry, describeAll))
    expect(lines.map((line) => [line.id, line.dismiss])).toEqual([
      ['agent:pane-waiting-new', 'dismiss'],
      ['agent:pane-waiting-old', 'dismiss'],
      ['agent:pane-permission', 'dismiss'],
      ['bot:bot-1:u1', 'cancel-item'],
      ['bot:bot-1:u2', 'cancel-item'],
      ['bot:bot-2', 'dismiss'],
      ['access:req-1', 'decline']
    ])
  })

  it('lists one line per waiting thing, most urgent first, each bot item on its own', () => {
    const entries = listActionPillEntries(
      sources,
      [
        { request: request('req-1', 'bot-1'), person: 'A teammate' },
        { request: request('req-2', 'bot-gone'), person: 'Someone' }
      ],
      items,
      SHOW_ALL
    )
    expect(entries.map((entry) => entry.id)).toEqual([
      'agent:pane-waiting-new',
      'agent:pane-waiting-old',
      'agent:pane-permission',
      'bot:bot-1:u1',
      'bot:bot-1:u2',
      'bot:bot-2',
      'access:req-1'
    ])
  })

  it('names who asks and where, never a workspace, chat or session id', () => {
    const lines = listActionPillEntries(
      sources,
      [{ request: request('req-1', 'bot-1'), person: 'A teammate' }],
      items,
      SHOW_ALL
    ).map((entry) => actionPillItemOf(entry, describeAll))
    for (const line of lines) {
      expect(JSON.stringify(line)).not.toContain('folder-1')
      expect(JSON.stringify(line)).not.toContain('chat-1')
    }
    expect(lines[0]).toEqual({
      id: 'agent:pane-waiting-new',
      kind: 'agent',
      title: 'Newer question',
      who: { kind: 'agent', agentType: 'claude' },
      place: 'orca · main',
      since: 7,
      dismiss: 'dismiss'
    })
    expect(lines[3]).toMatchObject({
      kind: 'bot',
      title: 'Pick a name',
      context: '#12',
      place: 'Launch',
      since: 30,
      who: { kind: 'bot', bot: { name: 'Helper', avatar: 'mascot:D1' } }
    })
    expect(lines[5]).toMatchObject({ id: 'bot:bot-2', title: 'Scout', count: 3 })
    expect(lines.at(-1)).toMatchObject({
      kind: 'access',
      title: 'A teammate',
      context: 'Helper',
      since: 40
    })
  })
})
