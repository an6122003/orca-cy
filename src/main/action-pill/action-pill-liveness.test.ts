import { describe, expect, it } from 'vitest'
import { chatPaneKey } from '../../shared/agent-session/view/chat-pane-address'
import { AGENT_STATUS_STALE_AFTER_MS } from '../../shared/agent-status/contracts/agent-status-freshness'
import type { AgentStatusIpcPayload } from '../../shared/agent-status/contracts/agent-status-ipc-payload'
import {
  judgeChatPane,
  judgePane,
  judgeTerminalPane,
  type ActionPillChatStatus,
  type ActionPillPaneRow
} from './action-pill-liveness'

const NOW = 1_000_000_000

function row(patch: Partial<ActionPillPaneRow>): ActionPillPaneRow {
  return { state: 'waiting', receivedAt: NOW - 1_000, ...patch }
}

describe('action pill chat liveness', () => {
  const live = { hostReady: true, known: true }

  it("shows a chat's prompt only while its host holds one, as the chat card does", () => {
    expect(judgeChatPane({ ...live, status: { status: 'attention' } })).toEqual({
      liveness: 'live',
      dismiss: 'cancel-request'
    })
    expect(judgeChatPane({ ...live, status: { status: 'idle', awaitsAnswer: true } })).toEqual({
      liveness: 'live',
      dismiss: 'skip'
    })
  })

  it('counts a chat whose turn ended, was cancelled or closed as expired', () => {
    const over: (ActionPillChatStatus | undefined)[] = [
      { status: 'idle' },
      { status: 'working' },
      { status: null },
      undefined
    ]
    for (const status of over) {
      expect(judgeChatPane({ ...live, status }).liveness).toBe('expired')
    }
  })

  it("leaves another computer's chat to the list, and can't tell before the host runs", () => {
    expect(judgeChatPane({ hostReady: true, known: false, status: undefined })).toEqual({
      liveness: 'live',
      dismiss: 'dismiss'
    })
    expect(judgeChatPane({ hostReady: false, known: false, status: undefined })).toEqual({
      liveness: 'unverified',
      dismiss: 'clear'
    })
  })
})

describe('action pill terminal liveness', () => {
  it('trusts a fresh waiting or blocked row', () => {
    expect(judgeTerminalPane(row({}), NOW)).toEqual({ liveness: 'live', dismiss: 'dismiss' })
    expect(judgeTerminalPane(row({ state: 'blocked' }), NOW).liveness).toBe('live')
  })

  it('counts a row that moved on as expired', () => {
    expect(judgeTerminalPane(row({ state: 'working' }), NOW).liveness).toBe('expired')
    expect(judgeTerminalPane(row({ state: 'done' }), NOW).liveness).toBe('expired')
  })

  it("can't tell from a row gone quiet or restored from before a restart", () => {
    const quiet = row({ receivedAt: NOW - AGENT_STATUS_STALE_AFTER_MS - 1 })
    expect(judgeTerminalPane(quiet, NOW)).toEqual({ liveness: 'unverified', dismiss: 'clear' })
    // Fresh evidence keeps an old row live.
    expect(judgeTerminalPane({ ...quiet, evidenceObservedAt: NOW - 5 }, NOW).liveness).toBe('live')
    expect(judgeTerminalPane(row({ restoredUnconfirmed: true }), NOW).liveness).toBe('unverified')
  })

  it('leaves a pane with no row here to the list: it runs on another computer', () => {
    expect(judgeTerminalPane(null, NOW)).toEqual({ liveness: 'live', dismiss: 'dismiss' })
  })
})

describe('action pill pane judgement', () => {
  const sessionId = 'session-1'
  function chat(status: ActionPillChatStatus | undefined, known = true) {
    return {
      readStatusSummary: () => status,
      deps: { store: { getConversation: () => (known ? { currentFence: 1 } : null) } }
    }
  }

  it('judges a chat pane by its host and a terminal pane by its row', () => {
    const paneKey = chatPaneKey(sessionId)
    expect(
      judgePane(paneKey, { chat: chat({ status: 'idle' }), rows: [], now: NOW }).liveness
    ).toBe('expired')
    expect(
      judgePane(paneKey, { chat: chat({ status: 'attention' }), rows: [], now: NOW }).dismiss
    ).toBe('cancel-request')
    expect(judgePane(paneKey, { chat: null, rows: [], now: NOW }).liveness).toBe('unverified')

    const terminal: AgentStatusIpcPayload[] = []
    expect(judgePane('tab-1:leaf-1', { chat: null, rows: terminal, now: NOW }).liveness).toBe(
      'live'
    )
  })
})
