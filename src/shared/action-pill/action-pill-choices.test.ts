import { describe, expect, it } from 'vitest'
import { approvalChoices, questionChoice } from './action-pill-choices'

describe('approval choices', () => {
  it('makes the narrowest grant the main action and every refusal a warning', () => {
    const choices = approvalChoices([
      { id: 'always', label: 'Yes, and don’t ask again', intent: 'allow_always' },
      { id: 'once', label: 'Yes', intent: 'allow_once' },
      { id: 'no', label: 'No', description: 'Tell it why', intent: 'reject_once' },
      { id: 'stop', label: 'Stop' }
    ])
    expect(choices.map((choice) => [choice.id, choice.tone])).toEqual([
      ['always', 'neutral'],
      ['once', 'allow'],
      ['no', 'deny'],
      ['stop', 'neutral']
    ])
    expect(choices[2]?.description).toBe('Tell it why')
  })

  it('reads the grant and refusal from the label when the host names no intents', () => {
    const choices = approvalChoices([
      { id: 'a', label: 'Approve' },
      { id: 'b', label: 'Allow for this chat' },
      { id: 'c', label: 'Don’t allow' },
      { id: 'd', label: 'Later' }
    ])
    expect(choices.map((choice) => choice.tone)).toEqual(['allow', 'neutral', 'deny', 'neutral'])
  })
})

describe('question choices', () => {
  it('turns a trailing (Recommended) into the tone and keeps the rest of the label', () => {
    expect(questionChoice({ id: 'q1:0', label: 'Tabs (Recommended)' })).toEqual({
      id: 'q1:0',
      label: 'Tabs',
      tone: 'recommended'
    })
    expect(questionChoice({ id: 'q1:1', label: 'Spaces', description: 'Two of them' })).toEqual({
      id: 'q1:1',
      label: 'Spaces',
      description: 'Two of them',
      tone: 'neutral'
    })
  })

  it('takes a recommendation the ask carried apart from the label', () => {
    expect(questionChoice({ id: '0', label: 'Ship it' }, true).tone).toBe('recommended')
    expect(questionChoice({ id: '1', label: '(Recommended)' }).tone).toBe('neutral')
  })
})
