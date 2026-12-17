import { expect, it } from 'vitest'
import { claudeRemoteWorkerSessionId, isClaudeRemotePartition } from './claude-remote-session-types'

it("accepts only Orca's isolated browser profiles", () => {
  expect(isClaudeRemotePartition('persist:orca-browser-session-911792dc')).toBe(true)
  expect(
    isClaudeRemotePartition('persist:orca-profile-work-1a2b3c4d-browser-session-911792dc')
  ).toBe(true)
  expect(isClaudeRemotePartition('persist:orca-browser')).toBe(false)
  expect(isClaudeRemotePartition('persist:orca-browser-session-')).toBe(false)
  expect(isClaudeRemotePartition('persist:orca-profile-work-1a2b-browser-default')).toBe(false)
  expect(isClaudeRemotePartition('persist:other')).toBe(false)
})

it("takes the remote's session id from its own messages only", () => {
  expect(claudeRemoteWorkerSessionId({ type: 'assistant', session_id: 'w' })).toBe('w')
  expect(claudeRemoteWorkerSessionId({ type: 'system', subtype: 'init', session_id: 'w' })).toBe(
    'w'
  )
  expect(claudeRemoteWorkerSessionId({ type: 'control_request', session_id: 'viewer' })).toBe(null)
  expect(claudeRemoteWorkerSessionId({ type: 'user', session_id: '' })).toBe(null)
})
