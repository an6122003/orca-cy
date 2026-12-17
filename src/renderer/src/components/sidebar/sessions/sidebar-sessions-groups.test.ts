import { expect, it } from 'vitest'
import { aiVaultSessionAt } from '../../../../../shared/ai-vault/session-display/ai-vault-session-test-fixture'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import {
  EMPTY_CLAUDE_DESKTOP_INDEX,
  type ClaudeDesktopIndex
} from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import type { AgentDotState } from '@/components/agent/status/AgentStateDot'
import {
  claudeDesktopLookup,
  describeSidebarSession,
  groupSidebarSessions,
  nestSidebarSessions
} from './sidebar-sessions-groups'

const LABELS = {
  pinned: 'Pinned',
  noFolder: 'No folder',
  orca: 'Orca',
  claudeCode: 'Claude Code',
  claudeDesktop: 'Claude Desktop',
  otherAccount: 'Other account'
}

function session(
  id: string,
  agent: AiVaultSession['agent'],
  updatedAt: string,
  extra: Partial<AiVaultSession> = {}
): AiVaultSession {
  return { ...aiVaultSessionAt('/w/app'), id, sessionId: id, agent, updatedAt, ...extra }
}

function grouped(
  sessions: AiVaultSession[],
  index: ClaudeDesktopIndex = EMPTY_CLAUDE_DESKTOP_INDEX,
  orcaStates: Record<string, AgentDotState> = {}
): [string | null, string[]][] {
  const desktop = claudeDesktopLookup(index, LABELS)
  return groupSidebarSessions(
    sessions,
    (row) => describeSidebarSession(row, orcaStates[row.id] ?? null, desktop, LABELS),
    LABELS
  ).map((group) => [group.label, group.sessions.map((row) => row.id)])
}

function described(
  sessions: AiVaultSession[],
  index: ClaudeDesktopIndex = EMPTY_CLAUDE_DESKTOP_INDEX
): Map<string, ReturnType<typeof describeSidebarSession>> {
  const desktop = claudeDesktopLookup(index, LABELS)
  return new Map(
    sessions.map((row) => [row.id, describeSidebarSession(row, null, desktop, LABELS)])
  )
}

function desktopEntry(cliSessionId: string, accountId: string, extra = {}, profileId = 'Claude') {
  return {
    cliSessionId,
    currentCliSessionId: cliSessionId,
    desktopId: `local_${cliSessionId}`,
    parentDesktopId: null,
    fork: false,
    pullRequests: [],
    statusLine: null,
    folder: '/w/app',
    cwd: '/w/app',
    sshHost: null,
    pinned: false,
    sideChat: false,
    createdAt: null,
    profileId,
    accountId,
    title: null,
    archived: false,
    needsYou: false,
    unseenReply: false,
    lastActivityAt: null,
    lastFocusedAt: null,
    ...extra
  }
}

it('keeps sessions waiting on the person in their folder, as Claude Desktop does', () => {
  expect(
    grouped(
      [
        session('newest', 'claude', '2026-12-15T10:00:00Z'),
        session('old', 'codex', '2026-12-01T00:00:00Z'),
        session('fresh', 'claude', '2026-12-14T00:00:00Z'),
        session('replied', 'claude', '2026-12-13T00:00:00Z')
      ],
      EMPTY_CLAUDE_DESKTOP_INDEX,
      { old: 'permission', fresh: 'waiting', replied: 'done' }
    )
  ).toEqual([['app', ['newest', 'fresh', 'replied', 'old']]])
})

it('reads needs-you, unseen replies, archive and accounts from Claude Desktop', () => {
  const index: ClaudeDesktopIndex = {
    available: true,
    profiles: [{ id: 'Claude', label: 'Claude', isDefault: true }],
    accounts: [
      { profileId: 'Claude', id: 'acct-a', label: 'me@example.com', current: true },
      { profileId: 'Claude', id: 'acct-b', label: null, current: false }
    ],
    sessions: [
      desktopEntry('asks', 'acct-a', { needsYou: true }),
      desktopEntry('answered', 'acct-a', { unseenReply: true, lastActivityAt: 10_000 }),
      desktopEntry('archived', 'acct-a', { archived: true }),
      desktopEntry('plain', 'acct-a', { statusLine: 'Shipped the fix' }),
      desktopEntry('second', 'acct-b')
    ],
    live: [{ sessionId: 'terminal', status: 'waiting', entrypoint: 'cli' }]
  }
  const sessions = [
    session('asks', 'claude', '2026-12-10T00:00:00Z'),
    session('answered', 'claude', '2026-12-11T00:00:00Z'),
    session('archived', 'claude', '2026-12-15T00:00:00Z'),
    session('plain', 'claude', '2026-12-12T00:00:00Z'),
    session('second', 'claude', '2026-12-09T00:00:00Z'),
    session('terminal', 'claude', '2026-12-08T00:00:00Z'),
    session('bot', 'claude', '2026-12-14T00:00:00Z', { cwd: '/home/dev/.orca/bots/kiosk' })
  ]
  expect(grouped(sessions, index)).toEqual([
    ['kiosk', ['bot']],
    ['app', ['plain', 'answered', 'asks', 'second', 'terminal']]
  ])
  const info = described(sessions, index)
  expect(info.get('asks')?.attention).toBe('needs-you')
  expect(info.get('terminal')?.attention).toBe('needs-you')
  expect(info.get('answered')?.attention).toBe('reply')
  expect(info.get('plain')).toMatchObject({
    appLabel: 'Claude Desktop',
    statusLine: 'Shipped the fix'
  })
  expect(info.get('second')?.appLabel).toBe('Claude Desktop · Other account')
  expect(info.get('bot')?.appLabel).toBe('Orca')
  expect(info.get('terminal')?.appLabel).toBe('Claude Code')
})

it('names each session by its Claude Desktop profile and shows it once', () => {
  const index: ClaudeDesktopIndex = {
    available: true,
    profiles: [
      { id: 'Claude', label: 'Claude', isDefault: true },
      { id: 'Claude-Second', label: 'Claude Second', isDefault: false }
    ],
    accounts: [
      { profileId: 'Claude', id: 'acct-a', label: 'me@example.com', current: true },
      { profileId: 'Claude-Second', id: 'acct-c', label: null, current: true },
      { profileId: 'Claude-Second', id: 'acct-a', label: 'me@example.com', current: false }
    ],
    sessions: [
      desktopEntry('first', 'acct-a', {}, 'Claude'),
      desktopEntry('second', 'acct-c', {}, 'Claude-Second'),
      desktopEntry('old-login', 'acct-a', {}, 'Claude-Second'),
      // Listed by both profiles. Claude lists it but never opened it, so its newer write is not
      // an unread reply: Claude Second shows it read.
      desktopEntry('both', 'acct-a', { lastActivityAt: 90_000, unseenReply: true }, 'Claude'),
      desktopEntry(
        'both',
        'acct-c',
        { lastActivityAt: 10_000, lastFocusedAt: 20_000 },
        'Claude-Second'
      )
    ],
    live: []
  }
  const sessions = [
    session('first', 'claude', '2026-12-12T00:00:00Z'),
    session('second', 'claude', '2026-12-11T00:00:00Z'),
    session('old-login', 'claude', '2026-12-10T00:00:00Z'),
    session('both', 'claude', '2026-12-09T00:00:00Z')
  ]
  expect(grouped(sessions, index)).toEqual([['app', ['first', 'second', 'old-login', 'both']]])
  const info = described(sessions, index)
  expect(info.get('first')?.appLabel).toBe('Claude')
  expect(info.get('second')?.appLabel).toBe('Claude Second')
  expect(info.get('old-login')?.appLabel).toBe('Claude Second · me@example.com')
  // Opened only in Claude Second, so it belongs there although Claude wrote to its record later.
  expect(info.get('both')?.desktopProfileIds).toEqual(['Claude-Second', 'Claude'])
  expect(info.get('both')?.appLabel).toBe('Claude Second')
  expect(info.get('both')?.desktopProfileNumber).toBe(2)
})

it('groups by folder, naming folders that share a name by their parent too', () => {
  const sessions = [
    session('a', 'codex', '2026-12-10T00:00:00Z', { cwd: '/home/dev/api' }),
    session('b', 'codex', '2026-12-12T00:00:00Z', {
      cwd: '/home/dev/web/',
      codexHome: '/home/dev/.codex-work'
    }),
    session('c', 'gemini', '2026-12-11T00:00:00Z', { cwd: '/srv/other/api' }),
    session('d', 'claude', '2026-12-09T00:00:00Z', { cwd: null }),
    session('sub', 'claude', '2026-12-15T00:00:00Z', {
      subagent: { parentSessionId: 'a', agentType: null, status: null }
    }),
    session('empty', 'codex', '2026-12-15T00:00:00Z', { messageCount: 0 })
  ]
  expect(grouped(sessions)).toEqual([
    ['web', ['b']],
    ['other/api', ['c']],
    ['dev/api', ['a']],
    ['No folder', ['d']]
  ])
  expect(described(sessions).get('b')?.appLabel).toBe('Codex · .codex-work')
})

it('nests sub-sessions and forks under their parent, which sorts by its newest row', () => {
  const index: ClaudeDesktopIndex = {
    available: true,
    profiles: [{ id: 'Claude', label: 'Claude', isDefault: true }],
    accounts: [{ profileId: 'Claude', id: 'acct', label: null, current: true }],
    sessions: [
      desktopEntry('parent', 'acct'),
      desktopEntry('child', 'acct', { parentDesktopId: 'local_parent' }),
      desktopEntry('fork', 'acct', { parentDesktopId: 'local_parent', fork: true }),
      desktopEntry('grandchild', 'acct', { parentDesktopId: 'local_child' }),
      desktopEntry('other', 'acct'),
      desktopEntry('orphan', 'acct', { parentDesktopId: 'local_gone' })
    ],
    live: []
  }
  const rows = [
    session('parent', 'claude', '2026-01-01T00:00:00Z'),
    session('other', 'claude', '2026-01-02T00:00:00Z'),
    session('child', 'claude', '2026-01-03T00:00:00Z'),
    session('fork', 'claude', '2026-01-01T12:00:00Z'),
    session('grandchild', 'claude', '2026-01-04T00:00:00Z'),
    session('orphan', 'claude', '2026-01-01T06:00:00Z')
  ]
  const desktop = claudeDesktopLookup(index, LABELS)
  const [group] = groupSidebarSessions(
    rows,
    (row) => describeSidebarSession(row, null, desktop, LABELS),
    LABELS
  )
  expect(group?.sessions.map((row) => row.id)).toEqual(['parent', 'other', 'orphan'])
  expect(group?.children.get('parent')?.map((row) => row.id)).toEqual(['child', 'fork'])
  expect(group?.children.get('child')?.map((row) => row.id)).toEqual(['grandchild'])
  expect(group?.count).toBe(6)
})

it('keeps rows that point at each other at the top', () => {
  const rows = [
    session('a', 'claude', '2026-01-01T00:00:00Z'),
    session('b', 'claude', '2026-01-02T00:00:00Z')
  ]
  const parents: Record<string, string> = { a: 'b', b: 'a' }
  const nested = nestSidebarSessions(rows, (row) => parents[row.sessionId] ?? null)
  expect(nested.top.map((row) => row.id)).toEqual(['b', 'a'])
  expect(nested.children.size).toBe(0)
})

it('files sessions as Claude Desktop does: pinned first, its folder, families together, no side chats', () => {
  const index: ClaudeDesktopIndex = {
    available: true,
    profiles: [{ id: 'Claude', label: 'Claude', isDefault: true }],
    accounts: [{ profileId: 'Claude', id: 'acct', label: null, current: true }],
    sessions: [
      desktopEntry('pinned', 'acct', { pinned: true }),
      // Started in the repo; Desktop moved it to a worktree, and still files it under the repo.
      desktopEntry('worktree', 'acct', { folder: '/w/repo' }),
      // A sub-session that started elsewhere stays under its parent.
      desktopEntry('child', 'acct', { folder: '/w/elsewhere', parentDesktopId: 'local_worktree' }),
      desktopEntry('scratch', 'acct', { folder: null }),
      desktopEntry('btw', 'acct', { sideChat: true })
    ],
    live: []
  }
  const rows = [
    session('pinned', 'claude', '2026-01-01T00:00:00Z'),
    session('worktree', 'claude', '2026-01-02T00:00:00Z', { cwd: '/w/repo/.worktrees/x' }),
    session('child', 'claude', '2026-01-03T00:00:00Z', { cwd: '/w/elsewhere' }),
    session('scratch', 'claude', '2026-01-04T00:00:00Z', { cwd: '/scratch-workspaces/s1' }),
    session('btw', 'claude', '2026-01-05T00:00:00Z')
  ]
  expect(grouped(rows, index)).toEqual([
    ['Pinned', ['pinned']],
    ['No folder', ['scratch']],
    ['repo', ['worktree']]
  ])
})
