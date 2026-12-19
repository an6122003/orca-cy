import { describe, expect, it, vi } from 'vitest'
import { chatPaneKey } from '../../shared/agent-session/view/chat-pane-address'
import type { ConnectorAccessRequest } from '../../shared/connector-bot-access-contract'
import type { ActionPillChat } from './action-pill-chat-prompt'
import { dismissActionPillEntry, type ActionPillDismissDeps } from './action-pill-dismiss'
import type { ActionPillAgentEntry, ActionPillBot, ActionPillEntry } from './action-pill-items'
import type { ActionPillPaneJudgement } from './action-pill-liveness'
import type { ActionPillRpc } from './action-pill-rpc'

const bot: ActionPillBot = {
  id: 'bot-1',
  name: 'Helper',
  folderWorkspaceId: 'folder-1',
  chatSessionId: null,
  avatar: null
}

function pane(paneKey: string): ActionPillAgentEntry {
  return {
    kind: 'agent',
    id: `agent:${paneKey}`,
    paneKey,
    title: 'A question',
    since: 1,
    liveness: 'live',
    dismiss: 'dismiss',
    revision: 'waiting:1'
  }
}

function setup(now: ActionPillPaneJudgement) {
  const hide = vi.fn(async () => {})
  const rpc = vi.fn<ActionPillRpc>(async () => ({ ok: true, result: { ok: true } }))
  const cancel = vi.fn(async () => ({ ok: true }))
  const skipAsyncQuestions = vi.fn(async () => undefined)
  const chat: ActionPillChat = {
    publishedWork: () => undefined,
    currentWork: async () => ({ actionablePrompts: () => [] }),
    readStatusSummary: () => ({
      status: 'idle',
      awaitsAnswer: true,
      awaitsQuestion: { itemId: 'async-1', text: 'Which branch?' }
    }),
    respondToPrompt: async () => ({ ok: true }),
    cancel,
    skipAsyncQuestions,
    deps: { store: { getConversation: () => ({ currentFence: 1 }) } }
  }
  const deps: ActionPillDismissDeps = {
    chat,
    rpc,
    botItems: { existingStore: async () => null, views: async () => [] },
    dismissals: { hide },
    judge: () => now
  }
  return { deps, hide, rpc, cancel, skipAsyncQuestions }
}

describe('action pill dismiss', () => {
  it('counts a pane whose wait ended meanwhile as done, sending nothing', async () => {
    const { deps, hide, cancel } = setup({ liveness: 'expired', dismiss: 'dismiss' })
    const entry: ActionPillAgentEntry = { ...pane(chatPaneKey('s')), dismiss: 'cancel-request' }
    expect(await dismissActionPillEntry(entry, '3:ask-1', deps)).toEqual({ ok: true, gone: true })
    expect(hide).not.toHaveBeenCalled()
    expect(cancel).not.toHaveBeenCalled()
  })

  it("goes by the pane as it stands now: a chat's question is skipped through its host", async () => {
    const { deps, skipAsyncQuestions } = setup({ liveness: 'live', dismiss: 'skip' })
    expect(await dismissActionPillEntry(pane(chatPaneKey('s')), undefined, deps)).toEqual({
      ok: true
    })
    expect(skipAsyncQuestions).toHaveBeenCalledWith('s', 'async-1')
  })

  it('hides a terminal pane here at its revision, and an expired one is cleared the same way', async () => {
    for (const now of [
      { liveness: 'live', dismiss: 'dismiss' },
      { liveness: 'unverified', dismiss: 'clear' }
    ] satisfies ActionPillPaneJudgement[]) {
      const { deps, hide } = setup(now)
      expect(await dismissActionPillEntry(pane('tab-1:leaf-1'), undefined, deps)).toEqual({
        ok: true
      })
      expect(hide).toHaveBeenCalledWith('agent:tab-1:leaf-1', 'waiting:1')
    }
  })

  it('hides a bot counted as a whole until its count changes, and closes a gone item as done', async () => {
    const { deps, hide, rpc } = setup({ liveness: 'live', dismiss: 'dismiss' })
    const group: ActionPillEntry = { kind: 'bot-group', id: 'bot:bot-1', bot, count: 3 }
    expect(await dismissActionPillEntry(group, undefined, deps)).toEqual({ ok: true })
    expect(hide).toHaveBeenCalledWith('bot:bot-1', '3')
    const item = { uid: 'u1', label: '#1', title: 'Pick', chatTitle: null, since: 1 }
    expect(
      await dismissActionPillEntry({ kind: 'bot', id: 'bot:bot-1:u1', bot, item }, undefined, deps)
    ).toEqual({ ok: true, gone: true })
    expect(rpc).not.toHaveBeenCalled()
  })

  it("declines an access request as its prompt's Decline does", async () => {
    const { deps, rpc } = setup({ liveness: 'live', dismiss: 'dismiss' })
    const request: ConnectorAccessRequest = {
      requestId: 'req-1',
      botId: 'bot-1',
      source: 'slack',
      workspaceId: 'T1',
      workspaceName: 'Acme',
      requester: { id: 'U1', name: 'A teammate', handle: 'mate', detail: '' },
      createdAt: 1,
      expiresAt: 2
    }
    const entry: ActionPillEntry = {
      kind: 'access',
      id: 'access:req-1',
      bot,
      access: { request, person: 'A teammate' }
    }
    expect(await dismissActionPillEntry(entry, undefined, deps)).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('bots.access.decide', {
      requestId: 'req-1',
      decision: 'declined'
    })
  })
})
