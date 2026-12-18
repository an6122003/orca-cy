import { describe, expect, it } from 'vitest'
import type {
  AgentListStatus,
  AgentListVerdict
} from '../../shared/agent-status/presentation/agent-list-status'
import {
  actionPillItemOf,
  countActionPillItems,
  listActionPillEntries,
  type ActionPillBot,
  type ActionPillSources
} from './action-pill-items'

function verdict(status: AgentListStatus, sortAt: number, title: string): AgentListVerdict {
  return { listed: true, status, unread: false, clearable: false, sortAt, title }
}

const helper: ActionPillBot = {
  id: 'bot-1',
  name: 'Helper',
  folderWorkspaceId: 'folder-1',
  chatSessionId: 'chat-1'
}

const sources: ActionPillSources = {
  verdicts: {
    'pane-working': verdict('working', 9, 'Busy'),
    'pane-permission': verdict('permission', 5, 'Wants to run a command'),
    'pane-waiting-old': verdict('waiting', 1, 'Older question'),
    'pane-waiting-new': verdict('waiting', 7, 'Newer question'),
    'pane-done': verdict('done', 3, 'Finished'),
    'pane-unlisted': { listed: false }
  },
  botCounts: { 'bot-1': 2, 'bot-gone': 4 },
  bots: [helper]
}

describe('action pill items', () => {
  it('counts what Needs you counts: waiting panes, known bots, access requests', () => {
    expect(countActionPillItems(sources, 1)).toBe(3 + 2 + 1)
    expect(countActionPillItems({ verdicts: undefined, botCounts: {}, bots: [] }, 0)).toBe(0)
  })

  it('lists one line per waiting thing, most urgent first, and drops unknown bots', () => {
    const entries = listActionPillEntries(sources, [
      { requestId: 'req-1', botId: 'bot-1', person: 'A teammate' },
      { requestId: 'req-2', botId: 'bot-gone', person: 'Someone' }
    ])
    expect(entries.map((entry) => entry.id)).toEqual([
      'agent:pane-waiting-new',
      'agent:pane-waiting-old',
      'agent:pane-permission',
      'bot:bot-1',
      'access:req-1'
    ])
  })

  it('sends the window names and counts only, never workspace or session ids', () => {
    const items = listActionPillEntries(sources, [
      { requestId: 'req-1', botId: 'bot-1', person: 'A teammate' }
    ]).map(actionPillItemOf)
    for (const item of items) {
      expect(JSON.stringify(item)).not.toContain('folder-1')
      expect(JSON.stringify(item)).not.toContain('chat-1')
    }
    expect(items.at(-1)).toEqual({
      id: 'access:req-1',
      kind: 'access',
      botName: 'Helper',
      person: 'A teammate'
    })
  })
})
