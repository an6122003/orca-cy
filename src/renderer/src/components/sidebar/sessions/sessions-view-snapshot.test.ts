import { expect, it } from 'vitest'
import { aiVaultSessionAt } from '../../../../../shared/ai-vault/session-display/ai-vault-session-test-fixture'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { sessionsViewGroups, type SessionsViewSources } from './sessions-view-snapshot'
import type { SidebarSessionInfo } from './sidebar-session-info'

function session(id: string): AiVaultSession {
  return { ...aiVaultSessionAt('/w/app'), id, sessionId: id, agent: 'claude' }
}

const INFO: SidebarSessionInfo = {
  hidden: false,
  attention: null,
  state: null,
  unread: false,
  appKey: 'claude-desktop:Claude:1',
  appLabel: 'Claude Desktop',
  folder: '/w/app',
  pinned: false,
  remoteHost: null,
  statusLine: null,
  inClaudeDesktop: true,
  desktopProfileIds: [],
  profileIds: [],
  desktopProfileNumber: null,
  desktopIdByProfile: new Map(),
  desktopTitle: null,
  parentSessionId: null,
  fork: false,
  pullRequests: []
}

const SOURCES: SessionsViewSources = {
  describe: () => INFO,
  resumeInChat: () => ({ available: true, workspaceId: 'ws-app' }),
  untitled: 'Untitled',
  noFolder: 'No folder'
}

it('offers a phone no ready resume for a Desktop session whose transcript is not scanned', () => {
  const [group] = sessionsViewGroups(
    [
      {
        key: 'app',
        label: 'app',
        sessions: [session('kept'), session('claude-desktop-only:Claude|gone')],
        children: new Map(),
        count: 2
      }
    ],
    SOURCES
  )
  expect(group.rows.map((row) => [row.id, row.resume])).toEqual([
    ['kept', { providerSessionId: 'kept', workspaceId: 'ws-app' }],
    ['claude-desktop-only:Claude|gone', null]
  ])
})

it('lets a phone ask for rows blocked only by their folder being no project', () => {
  const [group] = sessionsViewGroups(
    [
      {
        key: 'app',
        label: 'app',
        sessions: [session('ready'), session('no-project'), session('claude-desktop-only:old')],
        children: new Map(),
        count: 3
      }
    ],
    {
      ...SOURCES,
      resumeInChat: (entry) =>
        entry.id === 'ready'
          ? { available: true, workspaceId: 'ws-app' }
          : { available: false, reason: 'workspace' }
    }
  )
  expect(group.rows.map((row) => [row.id, row.prepareResume])).toEqual([
    ['ready', false],
    ['no-project', true],
    ['claude-desktop-only:old', true]
  ])
})
