import type { Translate } from '@/i18n/use-translate'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const WEEK = 7 * DAY
const YEAR = 365 * DAY

/** How long ago a session last ran, as short as the row's end has room for: "now", "5m", "3h",
 *  "2d", "4w", "1y". A time a little ahead (clock drift) reads as "now". */
export function sessionAgeLabel(updatedMs: number, now: number, t: Translate): string {
  const age = Math.max(0, now - updatedMs)
  if (age < MINUTE) {
    return t('sidebar.sessions.ageNow', 'now')
  }
  if (age < HOUR) {
    return t('sidebar.sessions.ageMinutes', '{{value}}m', { value: Math.floor(age / MINUTE) })
  }
  if (age < DAY) {
    return t('sidebar.sessions.ageHours', '{{value}}h', { value: Math.floor(age / HOUR) })
  }
  if (age < WEEK) {
    return t('sidebar.sessions.ageDays', '{{value}}d', { value: Math.floor(age / DAY) })
  }
  if (age < YEAR) {
    return t('sidebar.sessions.ageWeeks', '{{value}}w', { value: Math.floor(age / WEEK) })
  }
  return t('sidebar.sessions.ageYears', '{{value}}y', { value: Math.floor(age / YEAR) })
}
