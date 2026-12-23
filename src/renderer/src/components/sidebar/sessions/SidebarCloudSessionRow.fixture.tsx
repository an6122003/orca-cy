// Cloud rows with the project each works in, and a row's right-click menu with its hand-offs.
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { mascotAvatar } from '../../../../../shared/bot-avatar'
import type { Bot } from '../../../../../shared/bot-types'
import type { ClaudeRemoteSessionDetails } from '../../../../../shared/claude-remote/claude-remote-session-types'
import { SidebarCloudSessionRow } from './SidebarCloudSessionRow'
import type { SidebarSessionLinkActions } from './SidebarSessionLinkMenuItems'
import { IDLE_CLOUD_ROW } from './use-cloud-row-state'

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
  chatSessionId: null,
  sidebarOrder: 0,
  createdAt: 1,
  updatedAt: 1
}

const LINKS: SidebarSessionLinkActions = {
  original: null,
  claudeDesktop: {
    inProfiles: [{ id: 'Claude', label: 'Claude' }],
    profiles: [{ id: 'Claude', label: 'Claude' }],
    open: () => {}
  },
  bots: [{ id: 'writer', name: 'Writer', bot: WRITER, attached: false, toggle: () => {} }]
}

function details(extra: Partial<ClaudeRemoteSessionDetails>): ClaudeRemoteSessionDetails {
  return {
    title: '',
    id: 'cse_1',
    parentId: null,
    orcaId: '00000000-0000-4000-8000-000000000001',
    working: false,
    needsYou: false,
    unread: false,
    fork: false,
    model: 'claude-opus-5-5',
    effort: 'high',
    context: { used: 82_000, max: 200_000 },
    repository: 'acme/acme-app',
    branch: 'main',
    connected: true,
    claudeCodeVersion: null,
    ...extra
  }
}

const ROWS: { title: string; updated: string; details: ClaudeRemoteSessionDetails | null }[] = [
  { title: 'Fix checkout retry', updated: '2h', details: details({}) },
  {
    title: 'Plan the launch week with every team lead',
    updated: '3h',
    details: details({ repository: 'acme/marketing-site-and-docs' })
  },
  { title: 'Seed the staging users', updated: '5h', details: details({ working: true }) },
  { title: 'Quick question', updated: '1d', details: details({ repository: null }) },
  { title: 'Not read from claude.ai yet', updated: '2d', details: null }
]

function Rows(): React.JSX.Element {
  return (
    <div className="flex h-[420px] flex-col bg-worktree-sidebar p-2 text-worktree-sidebar-foreground">
      {ROWS.map((row, index) => (
        <SidebarCloudSessionRow
          key={row.title}
          session={{ index: index + 1, title: row.title, updated: row.updated, origin: 'Cloud' }}
          details={row.details}
          state={IDLE_CLOUD_ROW}
          onOpen={() => {}}
          onRedownload={() => {}}
          links={LINKS}
        />
      ))}
    </div>
  )
}

export const projects = defineFixture({ width: 300, render: () => <Rows /> })

export const menu = defineFixture({
  width: 300,
  interact: async (frame) => {
    const row = frame.querySelector<HTMLElement>('button[aria-label="Fix checkout retry"]')
    row?.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 40, button: 2 })
    )
    await new Promise((resolve) => setTimeout(resolve, 150))
  },
  render: () => <Rows />
})
