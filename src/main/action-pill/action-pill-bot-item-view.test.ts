import { describe, expect, it } from 'vitest'
import type { BotItemQuestionShape } from '../../shared/bots/bot-item-ask'
import type {
  ActionPillAnswer,
  ActionPillQuestionAnswer
} from '../../shared/action-pill/action-pill-types'
import { botItemAnswerText, botItemPrompt, type BotItemAskView } from './action-pill-bot-item-view'

const oneLine: BotItemQuestionShape = {
  body: 'The deploy failed twice.',
  decisions: [
    {
      question: 'Retry the deploy?',
      replies: [
        { label: 'Retry now', detail: 'Same commit', recommended: true },
        { label: 'Wait', recommended: false }
      ]
    }
  ]
}

const twoLines: BotItemQuestionShape = {
  body: '',
  decisions: [
    {
      question: 'Which database?',
      replies: [
        { label: 'Postgres', recommended: false },
        { label: 'SQLite', recommended: false }
      ]
    },
    {
      question: 'Which checks?',
      multi: true,
      replies: [
        { label: 'Lint', recommended: false },
        { label: 'Tests', recommended: false }
      ]
    }
  ]
}

function answer(key: string, answers: ActionPillQuestionAnswer[]): ActionPillAnswer {
  return { id: 'bot:b1:u1', key, kind: 'answers', answers }
}

describe('bot item asks in the pill', () => {
  it('shows the ask with its body, quick replies, detail and the agent’s pick', () => {
    expect(botItemPrompt({ askId: 'e41', shape: oneLine, open: [0] })).toEqual({
      kind: 'questions',
      key: 'e41',
      intro: 'The deploy failed twice.',
      questions: [
        {
          id: '0',
          text: 'Retry the deploy?',
          multi: false,
          choices: [
            { id: '0', label: 'Retry now', description: 'Same commit', tone: 'recommended' },
            { id: '1', label: 'Wait', tone: 'neutral' }
          ],
          acceptsText: true,
          optional: false
        }
      ]
    })
  })

  it('posts a quick reply as its label and typed words as they are', () => {
    const ask: BotItemAskView = { askId: 'e41', shape: oneLine, open: [0] }
    const pick = answer('e41', [{ questionId: '0', choiceIds: ['0'] }])
    expect(botItemAnswerText(ask, pick)).toBe('Retry now')
    const typed = answer('e41', [{ questionId: '0', choiceIds: [], text: ' after lunch ' }])
    expect(botItemAnswerText(ask, typed)).toBe('after lunch')
  })

  it('shows only the open lines of an ask of several and answers them as named lines', () => {
    const ask: BotItemAskView = { askId: 'e7', shape: twoLines, open: [1] }
    expect(botItemPrompt(ask)).toMatchObject({
      questions: [{ id: '1', text: 'Which checks?', multi: true, optional: false }]
    })
    const picks = answer('e7', [{ questionId: '1', choiceIds: ['0', '1'], text: 'types' }])
    expect(botItemAnswerText(ask, picks)).toBe('Which checks? → Lint, Tests, types')
    const both: BotItemAskView = { ...ask, open: [0, 1] }
    expect(
      botItemAnswerText(
        both,
        answer('e7', [
          { questionId: '0', choiceIds: ['1'] },
          { questionId: '1', choiceIds: ['1'] }
        ])
      )
    ).toBe('Which database? → SQLite\nWhich checks? → Tests')
  })

  it('takes typed words alone for a question with no lines', () => {
    const ask: BotItemAskView = {
      askId: 'e3',
      shape: { body: 'What should I name it?', decisions: [] },
      open: []
    }
    expect(botItemPrompt(ask)).toMatchObject({
      questions: [{ id: '0', text: 'What should I name it?', choices: [], acceptsText: true }]
    })
    expect(
      botItemAnswerText(ask, answer('e3', [{ questionId: '0', choiceIds: [], text: 'Pelican' }]))
    ).toBe('Pelican')
  })

  it('refuses answers that no longer fit the ask shown', () => {
    const ask: BotItemAskView = { askId: 'e7', shape: twoLines, open: [1] }
    expect(botItemAnswerText(ask, answer('e8', [{ questionId: '1', choiceIds: ['0'] }]))).toBe(null)
    expect(botItemAnswerText(ask, answer('e7', [{ questionId: '0', choiceIds: ['0'] }]))).toBe(null)
    expect(botItemAnswerText(ask, answer('e7', [{ questionId: '1', choiceIds: ['5'] }]))).toBe(null)
    const single: BotItemAskView = { askId: 'e41', shape: oneLine, open: [0] }
    expect(
      botItemAnswerText(single, answer('e41', [{ questionId: '0', choiceIds: ['0', '1'] }]))
    ).toBe(null)
    expect(botItemAnswerText(single, answer('e41', [{ questionId: '0', choiceIds: [] }]))).toBe(
      null
    )
  })
})
