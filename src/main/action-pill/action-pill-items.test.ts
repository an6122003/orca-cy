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
  type ActionPillBot,
  type ActionPillDescribe,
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

describe('action pill items', () => {
  it('counts what Needs you counts: waiting panes, known bots, access requests', () => {
    expect(countActionPillItems(sources, 1)).toBe(3 + 2 + 3 + 1)
    expect(countActionPillItems({ verdicts: undefined, botCounts: {}, bots: [] }, 0)).toBe(0)
  })

  it('lists one line per waiting thing, most urgent first, each bot item on its own', () => {
    const entries = listActionPillEntries(
      sources,
      [
        { request: request('req-1', 'bot-1'), person: 'A teammate' },
        { request: request('req-2', 'bot-gone'), person: 'Someone' }
      ],
      items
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
      items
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
      since: 7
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
