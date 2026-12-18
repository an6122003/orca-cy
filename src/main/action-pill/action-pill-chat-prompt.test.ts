import { describe, expect, it, vi } from 'vitest'
import type {
  AgentJournalItemBody,
  AgentJournalRenderItem,
  AgentJournalResolution
} from '../../shared/agent-session/journal/agent-session-journal-types'
import {
  answerActionPillChatPrompt,
  readActionPillChatDetail,
  type ActionPillChat
} from './action-pill-chat-prompt'

const pending: AgentJournalResolution = {
  state: 'pending',
  selectedOptionId: null,
  resolvedBy: null,
  resolvedAt: null
}

function item(itemId: string, body: AgentJournalItemBody): AgentJournalRenderItem {
  return { itemId, revision: 3, body, sequence: 1, observedAt: 1 }
}

const approval = item('approval-1', {
  kind: 'approval',
  title: 'Run a command',
  displayName: 'Bash',
  detail: null,
  options: [
    { id: 'allow', label: 'Allow' },
    { id: 'deny', label: 'Deny' }
  ],
  resolution: pending
})

const freeTextQuestion = item('question-1', {
  kind: 'question',
  question: 'Which branch?',
  options: [{ id: 'main', label: 'main' }],
  freeTextQuestionId: 'q-free',
  resolution: pending
})

const twoQuestions = item('question-2', {
  kind: 'question',
  question: 'First?',
  options: [],
  questions: [
    { id: 'a', question: 'First?', multiSelect: false, options: [{ id: 'x', label: 'X' }] },
    { id: 'b', question: 'Second?', multiSelect: false, options: [{ id: 'y', label: 'Y' }] }
  ],
  resolution: pending
})

function fakeChat(prompts: AgentJournalRenderItem[]) {
  const respondToPrompt = vi.fn(async () => ({ ok: true }))
  const chat: ActionPillChat = {
    publishedWork: () => ({ actionablePrompts: prompts }),
    currentWork: async () => ({ actionablePrompts: () => prompts }),
    respondToPrompt,
    deps: { store: { getConversation: () => ({ currentFence: 7 }) } }
  }
  return { chat, respondToPrompt }
}

describe('action pill chat prompts', () => {
  it('shows an approval with its tool and every option', () => {
    const { chat } = fakeChat([approval])
    expect(readActionPillChatDetail(chat, 'session-1')).toMatchObject({
      kind: 'prompt',
      prompt: { kind: 'approval', tool: 'Bash', options: [{ id: 'allow' }, { id: 'deny' }] }
    })
  })

  it('sends an approval through respondToPrompt with the chat fence and the shown revision', async () => {
    const { chat, respondToPrompt } = fakeChat([approval])
    const ok = await answerActionPillChatPrompt(chat, 'session-1', {
      id: 'agent:pane',
      itemId: 'approval-1',
      revision: 3,
      optionId: 'deny'
    })
    expect(ok).toBe(true)
    expect(respondToPrompt).toHaveBeenCalledWith(
      expect.objectContaining({ userClient: 'desktop' }),
      expect.objectContaining({
        kind: 'approval',
        itemId: 'approval-1',
        expectedRevision: 3,
        optionId: 'deny',
        envelope: expect.objectContaining({ sessionId: 'session-1', expectedRuntimeFence: 7 })
      })
    )
  })

  it('sends a typed reply as the free-text answer of a one-question prompt', async () => {
    const { chat, respondToPrompt } = fakeChat([freeTextQuestion])
    expect(readActionPillChatDetail(chat, 's')).toMatchObject({
      prompt: { kind: 'question', acceptsText: true }
    })
    await answerActionPillChatPrompt(chat, 's', {
      id: 'agent:pane',
      itemId: 'question-1',
      revision: 3,
      text: 'release/2'
    })
    expect(respondToPrompt).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        kind: 'question',
        answers: [{ questionId: 'q-free', optionIds: [], other: 'release/2' }]
      })
    )
  })

  it('answers nothing for a stale revision, an unknown option, or a prompt the pill cannot ask', async () => {
    const { chat, respondToPrompt } = fakeChat([approval, twoQuestions])
    const base = { id: 'agent:pane', itemId: 'approval-1' }
    expect(
      await answerActionPillChatPrompt(chat, 's', { ...base, revision: 2, optionId: 'allow' })
    ).toBe(false)
    expect(
      await answerActionPillChatPrompt(chat, 's', { ...base, revision: 3, optionId: 'nope' })
    ).toBe(false)
    expect(
      await answerActionPillChatPrompt(chat, 's', {
        id: 'agent:pane',
        itemId: 'question-2',
        revision: 3,
        optionId: 'x'
      })
    ).toBe(false)
    expect(respondToPrompt).not.toHaveBeenCalled()
  })

  it('sends a multi-question prompt to Orca with its text', () => {
    const { chat } = fakeChat([twoQuestions])
    expect(readActionPillChatDetail(chat, 's')).toEqual({
      kind: 'open-only',
      text: 'First?\n\nSecond?'
    })
  })
})
