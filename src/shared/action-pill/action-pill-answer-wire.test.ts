import { describe, expect, it } from 'vitest'
import {
  isActionPillItemId,
  readActionPillAnswer,
  readActionPillShape
} from './action-pill-answer-wire'

const base = { id: 'agent:pane', key: '2:item-1' }

describe('action pill answer validation', () => {
  it('accepts a choice, or answers to each question', () => {
    expect(readActionPillAnswer({ ...base, kind: 'choice', choiceId: 'allow' })).toEqual({
      ...base,
      kind: 'choice',
      choiceId: 'allow'
    })
    const answers = [
      { questionId: 'q1', choiceIds: ['a', 'b'] },
      { questionId: 'q2', choiceIds: [], text: 'my own words' }
    ]
    expect(readActionPillAnswer({ ...base, kind: 'answers', answers })).toEqual({
      ...base,
      kind: 'answers',
      answers
    })
  })

  it('refuses anything malformed or oversized', () => {
    expect(readActionPillAnswer(null)).toBeNull()
    expect(readActionPillAnswer({ ...base })).toBeNull()
    expect(readActionPillAnswer({ ...base, kind: 'choice' })).toBeNull()
    expect(readActionPillAnswer({ ...base, key: '', kind: 'choice', choiceId: 'a' })).toBeNull()
    expect(readActionPillAnswer({ ...base, kind: 'answers', answers: [] })).toBeNull()
    expect(
      readActionPillAnswer({
        ...base,
        kind: 'answers',
        answers: [{ questionId: 'q1', choiceIds: ['a', 'a'] }]
      })
    ).toBeNull()
    expect(
      readActionPillAnswer({
        ...base,
        kind: 'answers',
        answers: [
          { questionId: 'q1', choiceIds: [] },
          { questionId: 'q1', choiceIds: ['b'] }
        ]
      })
    ).toBeNull()
    expect(
      readActionPillAnswer({
        ...base,
        kind: 'answers',
        answers: [{ questionId: 'q1', choiceIds: [], text: 'x'.repeat(16_001) }]
      })
    ).toBeNull()
    expect(isActionPillItemId('x'.repeat(2049))).toBe(false)
    expect(isActionPillItemId(42)).toBe(false)
  })
})

describe('action pill shape validation', () => {
  it('accepts a drawn rectangle for a layout', () => {
    const shape = { layoutId: 3, x: 28.5, y: 0, width: 180, height: 36 }
    expect(readActionPillShape(shape)).toEqual(shape)
  })

  it('refuses anything that is not a real rectangle', () => {
    const shape = { layoutId: 3, x: 0, y: 0, width: 180, height: 36 }
    expect(readActionPillShape(null)).toBeNull()
    expect(readActionPillShape({ ...shape, layoutId: 1.5 })).toBeNull()
    expect(readActionPillShape({ ...shape, width: -1 })).toBeNull()
    expect(readActionPillShape({ ...shape, x: Number.NaN })).toBeNull()
    expect(readActionPillShape({ ...shape, height: 1e9 })).toBeNull()
    expect(readActionPillShape({ x: 0, y: 0, width: 1, height: 1 })).toBeNull()
  })
})
