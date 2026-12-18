import { describe, expect, it } from 'vitest'
import type { TOptions } from 'i18next'
import { sessionAgeLabel } from './session-age'

const NOW = Date.parse('2026-06-15T12:00:00Z')
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

// Fills the fallback's {{value}} as i18n would, without loading the locale files.
const t = (_key: string, fallback: string, options?: TOptions): string =>
  fallback.replace('{{value}}', String(options?.value ?? ''))

describe('sessionAgeLabel', () => {
  it('reads under a minute, and a time ahead of the clock, as now', () => {
    expect(sessionAgeLabel(NOW - 59_000, NOW, t)).toBe('now')
    expect(sessionAgeLabel(NOW + 5 * MINUTE, NOW, t)).toBe('now')
  })

  it('uses the largest whole unit', () => {
    expect(sessionAgeLabel(NOW - 5 * MINUTE, NOW, t)).toBe('5m')
    expect(sessionAgeLabel(NOW - 3 * HOUR, NOW, t)).toBe('3h')
    expect(sessionAgeLabel(NOW - 2 * DAY, NOW, t)).toBe('2d')
    expect(sessionAgeLabel(NOW - 20 * DAY, NOW, t)).toBe('2w')
    expect(sessionAgeLabel(NOW - 400 * DAY, NOW, t)).toBe('1y')
  })
})
