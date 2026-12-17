import { defineFixture } from '../../../component-fixtures/component-fixture'
import { aiVaultSessionAt } from '../../../../../shared/ai-vault/session-display/ai-vault-session-test-fixture'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { ConfirmationDialogProvider } from '@/components/dismiss/confirmation/confirmation-dialog'
import { SidebarSessionsPane } from './SidebarSessionsPane'
import Sidebar from '../index'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { stubBots } from '../../../component-fixtures/fixture-bots'
import type { Bot } from '../../../../../shared/bot-types'
import { mascotAvatar } from '../../../../../shared/bot-avatar'
import type {
  ClaudeDesktopIndex,
  ClaudeDesktopSessionEntry
} from '../../../../../shared/claude-desktop/claude-desktop-session-types'

const MINUTE = 60_000

function sessionAt(
  id: string,
  agent: AiVaultSession['agent'],
  title: string,
  cwd: string,
  minutesAgo: number,
  extra: Partial<AiVaultSession> = {}
): AiVaultSession {
  const updatedAt = new Date(Date.now() - minutesAgo * MINUTE).toISOString()
  return {
    ...aiVaultSessionAt(cwd),
    id,
    sessionId: id,
    agent,
    title,
    updatedAt,
    modifiedAt: updatedAt,
    messageCount: 12,
    ...extra
  }
}

const ID = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const SESSIONS: AiVaultSession[] = [
  sessionAt(ID(1), 'claude', 'Fix checkout retry on iOS', '/home/dev/acme-app', 4),
  sessionAt(ID(2), 'claude', 'Draft the launch email', '/home/dev/.orca/bots/writer', 35),
  sessionAt(ID(3), 'claude', 'Review pricing page copy', '/home/dev/acme-site', 180),
  sessionAt(ID(4), 'claude', 'Plan the Q3 roadmap', '/home/dev/acme-docs', 50, {
    branch: 'roadmap-q3'
  }),
  sessionAt(ID(5), 'claude', 'Tidy the release notes', '/home/dev/acme-docs', 300),
  sessionAt(ID(6), 'claude', 'Rename the billing tables', '/home/dev/acme-api', 90),
  sessionAt(ID(7), 'codex', 'Port image resize to Rust', '/home/dev/acme-media', 12),
  sessionAt(ID(8), 'codex', 'Add CSV export to reports', '/home/dev/acme-api', 600),
  sessionAt(ID(9), 'antigravity', 'Landing page hero animation', '/home/dev/acme-site', 1440),
  sessionAt(ID(10), 'claude', 'Staging DB access for tester', '/home/dev/acme-docs', 20),
  sessionAt(ID(11), 'claude', 'Plan the Q3 roadmap (fork)', '/home/dev/acme-docs', 70),
  sessionAt(ID(12), 'claude', 'Seed the staging users', '/home/dev/acme-docs', 25),
  // Its worktree was removed, so the sidebar leaves it out.
  sessionAt(ID(13), 'codex', 'Old spike in a removed worktree', '/home/dev/worktrees/gone', 8),
  sessionAt(ID(14), 'claude', 'Backfill invoice totals', '/home/dev/acme-api', 400),
  // Started in the home folder: left out.
  sessionAt(ID(15), 'claude', 'Quick question about zsh', '/home/dev', 2)
]

const PR = (number: number, state: 'open' | 'merged' | 'closed') => ({
  number,
  state,
  url: `https://github.example/acme/docs/pull/${number}`
})

function desktopEntry(
  n: number,
  profileId: string,
  accountId: string,
  extra: Partial<ClaudeDesktopSessionEntry> = {}
): ClaudeDesktopSessionEntry {
  return {
    cliSessionId: ID(n),
    currentCliSessionId: ID(n),
    desktopId: `local_${n}`,
    parentDesktopId: null,
    fork: false,
    pullRequests: [],
    statusLine: null,
    profileId,
    accountId,
    title: null,
    folder: SESSIONS.find((session) => session.sessionId === ID(n))?.cwd ?? null,
    cwd: SESSIONS.find((session) => session.sessionId === ID(n))?.cwd ?? null,
    sshHost: null,
    pinned: false,
    sideChat: false,
    createdAt: null,
    archived: false,
    needsYou: false,
    unseenReply: false,
    lastActivityAt: null,
    lastFocusedAt: null,
    ...extra
  }
}

const DESKTOP: ClaudeDesktopIndex = {
  available: true,
  profiles: [
    { id: 'Claude', label: 'Claude', isDefault: true },
    { id: 'Claude-Second', label: 'Claude Second', isDefault: false }
  ],
  accounts: [
    { profileId: 'Claude', id: 'acct-work', label: 'dev@acme.example', current: true },
    { profileId: 'Claude-Second', id: 'acct-home', label: null, current: true }
  ],
  sessions: [
    desktopEntry(1, 'Claude', 'acct-work', {
      needsYou: true,
      statusLine: 'Asks whether to retry payment on a 502 or show the error'
    }),
    desktopEntry(3, 'Claude', 'acct-work', { unseenReply: true, lastActivityAt: Date.now() }),
    desktopEntry(4, 'Claude', 'acct-work', {
      statusLine: 'Roadmap drafted; three items wait on pricing',
      pullRequests: [PR(9, 'merged'), PR(12, 'merged'), PR(14, 'merged')]
    }),
    desktopEntry(10, 'Claude', 'acct-work', {
      parentDesktopId: 'local_4',
      statusLine: 'Gave the tester read access on staging',
      pullRequests: [PR(15, 'open')]
    }),
    desktopEntry(11, 'Claude', 'acct-work', { parentDesktopId: 'local_4', fork: true }),
    desktopEntry(12, 'Claude', 'acct-work', { parentDesktopId: 'local_10' }),
    desktopEntry(5, 'Claude-Second', 'acct-home', { pinned: true }),
    desktopEntry(6, 'Claude-Second', 'acct-home'),
    desktopEntry(2, 'Claude', 'acct-work'),
    // Desktop still lists these; their transcripts are gone (Claude Code clears old ones) or on
    // another computer.
    desktopEntry(20, 'Claude', 'acct-work', {
      title: 'Migrate billing to the new plans',
      folder: '/home/dev/acme-api',
      cwd: '/home/dev/acme-api',
      lastActivityAt: Date.now() - 45 * 24 * 60 * MINUTE,
      lastFocusedAt: Date.now() - 44 * 24 * 60 * MINUTE,
      statusLine: 'Billing moved; old plans archived'
    }),
    desktopEntry(21, 'Claude', 'acct-work', {
      title: 'Tune the training box',
      folder: '/srv/models',
      cwd: '/srv/models',
      sshHost: 'gpu-box',
      lastActivityAt: Date.now() - 200 * MINUTE,
      lastFocusedAt: Date.now() - 190 * MINUTE
    }),
    desktopEntry(22, 'Claude', 'acct-work', {
      title: 'Side question about the cache',
      folder: '/home/dev/acme-api',
      sideChat: true,
      lastActivityAt: Date.now() - 5 * MINUTE
    })
  ],
  // "Backfill invoice totals" is mid-turn in a terminal, so it glows and leads its folder.
  live: [{ sessionId: ID(14), status: 'busy', entrypoint: 'cli' }]
}

const WRITER: Bot = {
  id: 'writer',
  name: 'Writer',
  hostId: 'local',
  folder: 'writer',
  folderWorkspaceId: 'fw-writer',
  agent: 'claude',
  avatar: mascotAvatar('K2'),
  paused: false,
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  linear: null,
  github: null,
  chatSessionId: 'chat-writer',
  sidebarOrder: 0,
  createdAt: 1,
  updatedAt: 1
}

function stubSessions(sessions: AiVaultSession[]): void {
  stubBots([WRITER])
  Object.assign(window.api.aiVault, {
    listSessions: async () => ({
      sessions,
      issues: [],
      scannedAt: new Date().toISOString(),
      fingerprint: 'fixture'
    }),
    cancelListSessions: async () => undefined
  })
  Object.assign(window.api.shell, {
    pathsExist: async (paths: string[]) => paths.map((path) => !path.includes('/worktrees/gone'))
  })
  Object.assign(window.api.sessionLinks, {
    getClaudeDesktopIndex: async () => DESKTOP,
    listBotSessions: async () => ({ writer: [ID(3)] })
  })
}

async function waitForRows(frame: HTMLElement): Promise<void> {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (frame.querySelector('[data-sidebar-session-row]')) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

// Every app's sessions as Claude Desktop lists them: Pinned, then each folder, newest first.
export const byApp = defineFixture({
  width: 300,
  setup: () => stubSessions(SESSIONS),
  interact: waitForRows,
  render: () => (
    <div className="flex h-[860px] flex-col bg-worktree-sidebar">
      <ConfirmationDialogProvider>
        <SidebarSessionsPane hidden={false} />
      </ConfirmationDialogProvider>
    </div>
  )
})

// A row's right-click menu: Session History's actions, then Claude Desktop and the bots.
export const rowMenu = defineFixture({
  width: 300,
  setup: () => stubSessions(SESSIONS),
  interact: async (frame) => {
    await waitForRows(frame)
    const row = [...frame.querySelectorAll<HTMLElement>('[data-sidebar-session-row]')].find((el) =>
      el.textContent?.includes('Review pricing')
    )
    row?.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, clientX: 120, clientY: 160, button: 2 })
    )
    await new Promise((resolve) => setTimeout(resolve, 150))
  },
  render: () => (
    <div className="flex h-[860px] flex-col bg-worktree-sidebar">
      <ConfirmationDialogProvider>
        <SidebarSessionsPane hidden={false} />
      </ConfirmationDialogProvider>
    </div>
  )
})

// Sub-sessions and a fork nested under the session that started them, with PR badges.
export const subSessions = defineFixture({
  width: 300,
  setup: () => stubSessions(SESSIONS),
  interact: async (frame) => {
    await waitForRows(frame)
    frame
      .querySelector<HTMLElement>(
        '[data-sidebar-session-group="sessions:folder:/home/dev/acme-docs"]'
      )
      ?.scrollIntoView({ block: 'start' })
    await new Promise((resolve) => setTimeout(resolve, 150))
  },
  render: () => (
    <div className="flex h-[860px] flex-col bg-worktree-sidebar">
      <ConfirmationDialogProvider>
        <SidebarSessionsPane hidden={false} />
      </ConfirmationDialogProvider>
    </div>
  )
})

// The list scrolled to its end: older folders, Desktop sessions without a transcript here, an SSH one.
export const desktopProfiles = defineFixture({
  width: 300,
  setup: () => stubSessions(SESSIONS),
  interact: async (frame) => {
    await waitForRows(frame)
    // Rows keep arriving for a moment (Desktop's list, then each row's title): scroll once settled.
    await new Promise((resolve) => setTimeout(resolve, 400))
    const list = frame.querySelector<HTMLElement>('[data-sidebar-sessions-list]')
    list?.scrollTo({ top: list.scrollHeight })
    await new Promise((resolve) => setTimeout(resolve, 150))
  },
  render: () => (
    <div className="flex h-[860px] flex-col bg-worktree-sidebar">
      <ConfirmationDialogProvider>
        <SidebarSessionsPane hidden={false} />
      </ConfirmationDialogProvider>
    </div>
  )
})

const PROJECT_REPOS = [
  {
    id: 'acme-app',
    path: '/home/dev/acme-app',
    displayName: 'acme-app',
    badgeColor: '#2563eb',
    addedAt: 0
  },
  {
    id: 'acme-docs',
    path: '/home/dev/acme-docs',
    displayName: 'acme-docs',
    badgeColor: '#16a34a',
    addedAt: 1
  }
]

/** Projects list each project's sessions after its workspaces; the rest stay in Sessions. */
export const inProjects = defineFixture({
  width: 320,
  store: {
    repos: PROJECT_REPOS,
    worktreesByRepo: Object.fromEntries(
      PROJECT_REPOS.map((repo) => [
        repo.id,
        [
          makeWorktree({
            id: `${repo.id}::${repo.path}`,
            repoId: repo.id,
            path: repo.path,
            isMainWorktree: true,
            displayName: 'main',
            branch: 'refs/heads/main'
          })
        ]
      ])
    ),
    groupBy: 'repo'
  },
  setup: () => stubSessions(SESSIONS),
  interact: waitForRows,
  render: () => (
    <div className="flex h-[1100px] flex-col bg-worktree-sidebar">
      <ConfirmationDialogProvider>
        <Sidebar
          worktreeScrollOffsetRef={{ current: 0 }}
          worktreeScrollAnchorRef={{ current: null }}
        />
      </ConfirmationDialogProvider>
    </div>
  )
})
