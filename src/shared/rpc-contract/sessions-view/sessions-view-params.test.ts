import { expect, it } from 'vitest'
import { SessionsViewPrepareResumeParams } from './sessions-view-params'

it('takes only the row a phone wants opened, never a folder', () => {
  expect(SessionsViewPrepareResumeParams.safeParse({ rowId: 'row-1' }).success).toBe(true)
  expect(SessionsViewPrepareResumeParams.safeParse({ rowId: '' }).success).toBe(false)
  expect(SessionsViewPrepareResumeParams.safeParse({}).success).toBe(false)
  expect(SessionsViewPrepareResumeParams.safeParse({ rowId: 'row-1', cwd: '/w/app' }).success).toBe(
    false
  )
})
