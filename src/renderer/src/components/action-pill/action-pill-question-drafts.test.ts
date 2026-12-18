import { describe, expect, it } from 'vitest'
import type { ActionPillQuestion } from '../../../../shared/action-pill/action-pill-types'
import { pickChoice, questionAnswers, typeAnswer } from './action-pill-question-drafts'

function question(id: string, overrides: Partial<ActionPillQuestion> = {}): ActionPillQuestion {
  return {
    id,
    text: `Question ${id}`,
    multi: false,
    choices: [
      { id: 'a', label: 'A', tone: 'neutral' },
      { id: 'b', label: 'B', tone: 'recommended' }
    ],
    acceptsText: true,
    optional: false,
    ...overrides
  }
}

describe('question drafts', () => {
  it('keeps a single pick or typed words, never both', () => {
    const single = question('1')
    const picked = pickChoice({}, single, 'a')
    expect(pickChoice(picked, single, 'b')['1']).toEqual({ choiceIds: ['b'], text: '' })
    const typed = typeAnswer(picked, single, 'something else')
    expect(typed['1']).toEqual({ choiceIds: [], text: 'something else' })
    expect(pickChoice(typed, single, 'a')['1']).toEqual({ choiceIds: ['a'], text: '' })
  })

  it('toggles multi picks and keeps typed words beside them', () => {
    const multi = question('1', { multi: true })
    let drafts = pickChoice({}, multi, 'a')
    drafts = pickChoice(drafts, multi, 'b')
    drafts = typeAnswer(drafts, multi, 'and more')
    expect(drafts['1']).toEqual({ choiceIds: ['a', 'b'], text: 'and more' })
    expect(pickChoice(drafts, multi, 'a')['1']?.choiceIds).toEqual(['b'])
  })

  it('answers once every required question is answered', () => {
    const first = question('1')
    const second = question('2', { optional: true })
    const third = question('3', { choices: [] })
    const questions = [first, second, third]
    let drafts = pickChoice({}, first, 'b')
    expect(questionAnswers(questions, drafts)).toBeNull()
    drafts = typeAnswer(drafts, third, '  typed  ')
    expect(questionAnswers(questions, drafts)).toEqual([
      { questionId: '1', choiceIds: ['b'] },
      { questionId: '3', choiceIds: [], text: 'typed' }
    ])
  })

  it('needs at least one answer when every question may be skipped', () => {
    const second = question('2', { optional: true })
    const questions = [question('1', { optional: true }), second]
    expect(questionAnswers(questions, {})).toBeNull()
    expect(questionAnswers(questions, typeAnswer({}, second, 'x'))).toEqual([
      { questionId: '2', choiceIds: [], text: 'x' }
    ])
  })

  it('ignores typed words where a question takes none', () => {
    const closed = question('1', { acceptsText: false })
    expect(questionAnswers([closed], typeAnswer({}, closed, 'words'))).toBeNull()
  })
})
