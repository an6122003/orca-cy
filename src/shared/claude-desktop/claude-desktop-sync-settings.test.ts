import { describe, expect, it } from 'vitest'
import { loadedClaudeDesktopSync } from './claude-desktop-sync-settings'

const NOW = 1_000_000_000_000
const DAY = 24 * 60 * 60 * 1000

describe('loadedClaudeDesktopSync', () => {
  it('adds chats from the last day when no choice was saved', () => {
    expect(loadedClaudeDesktopSync(undefined, NOW)).toEqual({
      claudeDesktopSyncMode: 'chats',
      claudeDesktopSyncSince: NOW - DAY
    })
  })

  it('keeps a saved choice, off included', () => {
    expect(
      loadedClaudeDesktopSync({ claudeDesktopSyncMode: 'off', claudeDesktopSyncSince: null }, NOW)
    ).toEqual({ claudeDesktopSyncMode: 'off', claudeDesktopSyncSince: null })
    expect(
      loadedClaudeDesktopSync(
        { claudeDesktopSyncMode: 'chats-and-bots', claudeDesktopSyncSince: 5 },
        NOW
      )
    ).toEqual({ claudeDesktopSyncMode: 'chats-and-bots', claudeDesktopSyncSince: 5 })
  })
})
