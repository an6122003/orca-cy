import { expect, it } from 'vitest'
import { claudeRemoteProviderSessionId } from './claude-remote-registry'

it('gives each remote session one fixed UUID', () => {
  const id = claudeRemoteProviderSessionId('session_01abc')
  expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  expect(claudeRemoteProviderSessionId('session_01abc')).toBe(id)
  expect(claudeRemoteProviderSessionId('session_01abd')).not.toBe(id)
})

it('gives each copy of a session its own UUID, the first one unchanged', () => {
  const first = claudeRemoteProviderSessionId('session_01abc')
  expect(claudeRemoteProviderSessionId('session_01abc', 0)).toBe(first)
  const second = claudeRemoteProviderSessionId('session_01abc', 1)
  expect(second).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  expect(second).not.toBe(first)
  expect(claudeRemoteProviderSessionId('session_01abc', 2)).not.toBe(second)
})
