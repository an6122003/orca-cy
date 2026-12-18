import { describe, expect, it } from 'vitest'
import { translate } from '@/i18n/i18n'
import { sessionAgeLabel } from './sidebar-session-age'

const NOW = Date.parse('2026-06-15T12:00:00Z')
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

describe('sessionAgeLabel', () => {
  it('reads under a minute, and a time ahead of the clock, as now', () => {
    expect(sessionAgeLabel(NOW - 59_000, NOW, translate)).toBe('now')
    expect(sessionAgeLabel(NOW + 5 * MINUTE, NOW, translate)).toBe('now')
  })

  it('uses the largest whole unit', () => {
    expect(sessionAgeLabel(NOW - 5 * MINUTE, NOW, translate)).toBe('5m')
    expect(sessionAgeLabel(NOW - 59 * MINUTE, NOW, translate)).toBe('59m')
    expect(sessionAgeLabel(NOW - 3 * HOUR, NOW, translate)).toBe('3h')
    expect(sessionAgeLabel(NOW - 2 * DAY, NOW, translate)).toBe('2d')
    expect(sessionAgeLabel(NOW - 20 * DAY, NOW, translate)).toBe('2w')
    expect(sessionAgeLabel(NOW - 400 * DAY, NOW, translate)).toBe('1y')
  })
})
