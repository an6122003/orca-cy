import { expect, it } from 'vitest'
import {
  SessionsViewGiveCloudParams,
  SessionsViewPrepareResumeParams
} from './sessions-view-params'

it('takes only the row a phone wants opened, never a folder', () => {
  expect(SessionsViewPrepareResumeParams.safeParse({ rowId: 'row-1' }).success).toBe(true)
  expect(SessionsViewPrepareResumeParams.safeParse({ rowId: '' }).success).toBe(false)
  expect(SessionsViewPrepareResumeParams.safeParse({}).success).toBe(false)
  expect(SessionsViewPrepareResumeParams.safeParse({ rowId: 'row-1', cwd: '/w/app' }).success).toBe(
    false
  )
})

it('gives a cloud row to a bot by name only, never by an id or sign-in the phone picks', () => {
  const row = { profileId: 'main', title: 'Fix login', botId: 'writer', attached: true }
  expect(SessionsViewGiveCloudParams.safeParse(row).success).toBe(true)
  expect(SessionsViewGiveCloudParams.safeParse({ ...row, partition: 'persist:x' }).success).toBe(
    false
  )
})
