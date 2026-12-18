import { describe, expect, it, vi } from 'vitest'
import type {
  AgentJournalItemBody,
  AgentJournalRenderItem,
  AgentJournalResolution
} from '../../shared/agent-session/journal/agent-session-journal-types'
import type { ActionPillQuestionAnswer } from '../../shared/action-pill/action-pill-types'
import {
  answerActionPillChatPrompt,
  readActionPillChatPrompt,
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
    { id: 'allow', label: 'Yes', intent: 'allow_once' },
    { id: 'always', label: 'Yes, always', intent: 'allow_always' },
    { id: 'deny', label: 'No', intent: 'reject_once' }
  ],
  resolution: pending
})

// What Claude's AskUserQuestion becomes: one question, options with descriptions, Other allowed.
const askUserQuestion = item('ask-1', {
  kind: 'question',
  question: 'Which layout?',
  options: [
    { id: 'q1:0', label: 'Sidebar (Recommended)', description: 'Keeps the list in view' },
    { id: 'q1:1', label: 'Tabs', description: 'One thing at a time' },
    { id: 'q1:2', label: 'Both', description: 'Sidebar plus tabs' }
  ],
  freeTextQuestionId: 'q1',
  questions: [
    {
      id: 'q1',
      question: 'Which layout?',
      header: 'Layout',
      multiSelect: false,
      options: [
        { id: 'q1:0', label: 'Sidebar (Recommended)', description: 'Keeps the list in view' },
        { id: 'q1:1', label: 'Tabs', description: 'One thing at a time' },
        { id: 'q1:2', label: 'Both', description: 'Sidebar plus tabs' }
      ],
      freeTextQuestionId: 'q1',
      skippable: true
    }
  ],
  resolution: pending
})

const twoQuestions = item('ask-2', {
  kind: 'question',
  question: 'Which checks?',
  options: [],
  questions: [
    {
      id: 'q1',
      question: 'Which checks?',
      multiSelect: true,
      options: [
        { id: 'q1:0', label: 'Lint' },
        { id: 'q1:1', label: 'Tests' }
      ],
      freeTextQuestionId: 'q1',
      skippable: true
    },
    {
      id: 'q2',
      question: 'Ship today?',
      multiSelect: false,
      options: [
        { id: 'q2:0', label: 'Yes' },
        { id: 'q2:1', label: 'No' }
      ]
    }
  ],
  resolution: pending
})

function fakeChat(prompts: AgentJournalRenderItem[], published = prompts) {
  const respondToPrompt = vi.fn(async () => ({ ok: true }))
  const chat: ActionPillChat = {
    publishedWork: () => (published.length ? { actionablePrompts: published } : undefined),
    currentWork: async () => ({ actionablePrompts: () => prompts }),
    respondToPrompt,
    deps: { store: { getConversation: () => ({ currentFence: 7 }) } }
  }
  return { chat, respondToPrompt }
}

describe('action pill chat prompts', () => {
  it('reads a waiting question from the journal when the status publish has none', async () => {
    const { chat } = fakeChat([askUserQuestion], [])
    expect(await readActionPillChatPrompt(chat, 's')).toMatchObject({ kind: 'questions' })
  })

  it('shows an AskUserQuestion in full: header, described options, the pick and Other', async () => {
    const { chat } = fakeChat([askUserQuestion])
    expect(await readActionPillChatPrompt(chat, 's')).toEqual({
      kind: 'questions',
      key: '3:ask-1',
      questions: [
        {
          id: 'q1',
          header: 'Layout',
          text: 'Which layout?',
          multi: false,
          choices: [
            {
              id: 'q1:0',
              label: 'Sidebar',
              description: 'Keeps the list in view',
              tone: 'recommended'
            },
            { id: 'q1:1', label: 'Tabs', description: 'One thing at a time', tone: 'neutral' },
            { id: 'q1:2', label: 'Both', description: 'Sidebar plus tabs', tone: 'neutral' }
          ],
          acceptsText: true,
          optional: false
        }
      ]
    })
  })

  it('answers several questions, several picks and typed words in one reply', async () => {
    const { chat, respondToPrompt } = fakeChat([twoQuestions])
    const prompt = await readActionPillChatPrompt(chat, 's')
    expect(prompt).toMatchObject({
      questions: [
        { id: 'q1', multi: true, optional: true },
        { id: 'q2', multi: false, optional: false, acceptsText: false }
      ]
    })
    const ok = await answerActionPillChatPrompt(chat, 's', {
      id: 'agent:pane',
      key: '3:ask-2',
      kind: 'answers',
      answers: [
        { questionId: 'q1', choiceIds: ['q1:0', 'q1:1'], text: 'and types' },
        { questionId: 'q2', choiceIds: ['q2:0'] }
      ]
    })
    expect(ok).toBe(true)
    expect(respondToPrompt).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        kind: 'question',
        itemId: 'ask-2',
        expectedRevision: 3,
        answers: [
          { questionId: 'q1', optionIds: ['q1:0', 'q1:1'], other: 'and types' },
          { questionId: 'q2', optionIds: ['q2:0'] }
        ]
      })
    )
  })

  it('shows an approval with its tones and sends the pick with the chat fence', async () => {
    const { chat, respondToPrompt } = fakeChat([approval])
    expect(await readActionPillChatPrompt(chat, 's')).toMatchObject({
      kind: 'approval',
      tool: 'Bash',
      choices: [
        { id: 'allow', tone: 'allow' },
        { id: 'always', tone: 'neutral' },
        { id: 'deny', tone: 'deny' }
      ]
    })
    expect(
      await answerActionPillChatPrompt(chat, 'session-1', {
        id: 'agent:pane',
        key: '3:approval-1',
        kind: 'choice',
        choiceId: 'deny'
      })
    ).toBe(true)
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

  it('answers nothing that no longer fits the prompt as it stands', async () => {
    const { chat, respondToPrompt } = fakeChat([approval, twoQuestions])
    const pick = (key: string, choiceId: string) =>
      answerActionPillChatPrompt(chat, 's', { id: 'agent:pane', key, kind: 'choice', choiceId })
    const reply = (answers: ActionPillQuestionAnswer[]) =>
      answerActionPillChatPrompt(chat, 's', {
        id: 'agent:pane',
        key: '3:ask-2',
        kind: 'answers',
        answers
      })
    expect(await pick('2:approval-1', 'allow')).toBe(false)
    expect(await pick('3:approval-1', 'nope')).toBe(false)
    expect(await reply([{ questionId: 'q2', choiceIds: ['q2:0', 'q2:1'] }])).toBe(false)
    expect(await reply([{ questionId: 'q1', choiceIds: ['q1:0'] }])).toBe(false)
    expect(
      await reply([
        { questionId: 'q1', choiceIds: [] },
        { questionId: 'q2', choiceIds: [], text: 'maybe' }
      ])
    ).toBe(false)
    expect(respondToPrompt).not.toHaveBeenCalled()
  })
})
