import { describe, expect, it } from 'vitest'
import { isActionPillItemId, readActionPillAnswer } from './action-pill-types'

describe('action pill answer validation', () => {
  it('accepts an option pick or a non-blank reply', () => {
    const base = { id: 'agent:pane', itemId: 'item-1', revision: 2 }
    expect(readActionPillAnswer({ ...base, optionId: 'allow' })).toEqual({
      ...base,
      optionId: 'allow'
    })
    expect(readActionPillAnswer({ ...base, text: 'yes please' })).toEqual({
      ...base,
      text: 'yes please'
    })
  })

  it('refuses anything malformed or oversized', () => {
    const base = { id: 'agent:pane', itemId: 'item-1', revision: 2 }
    expect(readActionPillAnswer(null)).toBeNull()
    expect(readActionPillAnswer({ ...base })).toBeNull()
    expect(readActionPillAnswer({ ...base, text: '   ' })).toBeNull()
    expect(readActionPillAnswer({ ...base, revision: 1.5, optionId: 'a' })).toBeNull()
    expect(readActionPillAnswer({ ...base, id: '', optionId: 'a' })).toBeNull()
    expect(readActionPillAnswer({ ...base, text: 'x'.repeat(16_001) })).toBeNull()
    expect(isActionPillItemId('x'.repeat(2049))).toBe(false)
    expect(isActionPillItemId(42)).toBe(false)
  })
})
