import { expect, it } from 'vitest'
import { claudeCloudSessionWebUrl } from './claude-cloud-session-links'

it("links a cloud session's page from either spelling of its id, and nothing else", () => {
  expect(claudeCloudSessionWebUrl('cse_01AbC')).toBe('https://claude.ai/code/session_01AbC')
  expect(claudeCloudSessionWebUrl('session_01AbC')).toBe('https://claude.ai/code/session_01AbC')
  expect(claudeCloudSessionWebUrl('cse_01/../x')).toBeNull()
  expect(claudeCloudSessionWebUrl('0b9f6a52-0000-4000-8000-000000000000')).toBeNull()
})
