import { expect, it } from 'vitest'
import { aiVaultSessionAt } from '../../../../../shared/ai-vault/session-display/ai-vault-session-test-fixture'
import type {
  ClaudeDesktopIndex,
  ClaudeDesktopSessionEntry
} from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import {
  claudeDesktopOnlySessions,
  isClaudeDesktopOnlySession
} from './claude-desktop-only-sessions'

function entry(
  cliSessionId: string,
  desktopId: string,
  extra: Partial<ClaudeDesktopSessionEntry> = {}
): ClaudeDesktopSessionEntry {
  return {
    cliSessionId,
    currentCliSessionId: cliSessionId,
    desktopId,
    parentDesktopId: null,
    fork: false,
    pullRequests: [],
    statusLine: null,
    profileId: 'Claude',
    accountId: 'acct',
    title: `Title ${cliSessionId}`,
    folder: '/w/app',
    cwd: '/w/app',
    sshHost: null,
    pinned: false,
    sideChat: false,
    createdAt: 1_000,
    archived: false,
    needsYou: false,
    unseenReply: false,
    lastActivityAt: 2_000,
    lastFocusedAt: null,
    ...extra
  }
}

function index(sessions: ClaudeDesktopSessionEntry[]): ClaudeDesktopIndex {
  return { available: true, profiles: [], accounts: [], sessions, live: [] }
}

it('adds a row for each Desktop session whose transcript was not scanned', () => {
  const scanned = ['kept', 'older'].map((id) => ({
    ...aiVaultSessionAt('/w/app'),
    id,
    sessionId: id
  }))
  const rows = claudeDesktopOnlySessions(
    scanned,
    index([
      entry('kept', 'local_kept'),
      entry('gone', 'local_gone', { cwd: '/w/app/.worktrees/x' }),
      // The same session in a second profile gets one row.
      entry('gone', 'local_gone2', { profileId: 'Claude-Second' }),
      entry('archived', 'local_archived', { archived: true }),
      entry('btw', 'local_btw', { sideChat: true }),
      // A record whose older Claude Code id has the transcript is already shown.
      entry('older', 'local_moved', { currentCliSessionId: 'newer' }),
      entry('newer', 'local_moved', { currentCliSessionId: 'newer' })
    ])
  )
  expect(rows.map((row) => [row.sessionId, row.title, row.cwd])).toEqual([
    ['gone', 'Title gone', '/w/app/.worktrees/x']
  ])
  expect(rows[0]).toMatchObject({ agent: 'claude', updatedAt: new Date(2_000).toISOString() })
  expect(rows.every(isClaudeDesktopOnlySession)).toBe(true)
  expect(isClaudeDesktopOnlySession(scanned[0]!)).toBe(false)
})
