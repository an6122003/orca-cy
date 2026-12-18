import type { Translate } from '../i18n/mobile-i18n'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const WEEK = 7 * DAY
const YEAR = 365 * DAY

/** How long ago a session last ran, as the computer's sidebar shows it at a row's end: "now", "5m",
 *  "3h", "2d", "4w", "1y". A time a little ahead (clock drift) reads as "now". */
export function sessionAgeLabel(updatedMs: number, now: number, t: Translate): string {
  const age = Math.max(0, now - updatedMs)
  if (age < MINUTE) {
    return t('sessionsView.ageNow', 'now')
  }
  if (age < HOUR) {
    return t('sessionsView.ageMinutes', '{{value}}m', { value: Math.floor(age / MINUTE) })
  }
  if (age < DAY) {
    return t('sessionsView.ageHours', '{{value}}h', { value: Math.floor(age / HOUR) })
  }
  if (age < WEEK) {
    return t('sessionsView.ageDays', '{{value}}d', { value: Math.floor(age / DAY) })
  }
  if (age < YEAR) {
    return t('sessionsView.ageWeeks', '{{value}}w', { value: Math.floor(age / WEEK) })
  }
  return t('sessionsView.ageYears', '{{value}}y', { value: Math.floor(age / YEAR) })
}
