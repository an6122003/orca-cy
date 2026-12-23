// Cloud rows under their projects, as Claude's own list groups them, and a row's right-click menu.
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { mascotAvatar } from '../../../../../shared/bot-avatar'
import type { Bot } from '../../../../../shared/bot-types'
import type { ClaudeRemoteSessionDetails } from '../../../../../shared/claude-remote/claude-remote-session-types'
import { SidebarCloudProjectGroup } from './SidebarCloudProjectGroup'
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

type RowSpec = {
  title: string
  updated?: string
  depth?: number
  children?: number
  open?: boolean
  extra?: Partial<ClaudeRemoteSessionDetails>
}

const PROJECTS: { label: string | null; rows: RowSpec[] }[] = [
  {
    label: 'acme-app',
    rows: [
      { title: 'Fix checkout retry on every device', children: 2, open: true },
      { title: 'Seed the staging users', depth: 1, extra: { working: true } },
      { title: 'Compare coupon trackers', depth: 1, children: 1 }
    ]
  },
  {
    label: 'marketing-site',
    rows: [{ title: 'Plan the launch week with every team lead', extra: { unread: true } }]
  },
  { label: null, rows: [{ title: 'Quick question', updated: '1d ago' }] }
]

function Rows(): React.JSX.Element {
  return (
    <div className="flex h-[420px] flex-col bg-worktree-sidebar p-2 text-worktree-sidebar-foreground">
      {PROJECTS.map((project) => (
        <SidebarCloudProjectGroup
          key={project.label ?? ''}
          label={project.label}
          repository={project.label ? `acme/${project.label}` : null}
          onComputer
        >
          {project.rows.map((row, index) => (
            <SidebarCloudSessionRow
              key={row.title}
              session={{
                index: index + 1,
                title: row.title,
                updated: row.updated ?? '2h ago',
                origin: 'Remote Control'
              }}
              details={details(row.extra ?? {})}
              state={IDLE_CLOUD_ROW}
              onOpen={() => {}}
              onRedownload={() => {}}
              links={LINKS}
              depth={row.depth}
              subSessions={
                row.children
                  ? { count: row.children, open: row.open ?? false, onToggle: () => {} }
                  : null
              }
            />
          ))}
        </SidebarCloudProjectGroup>
      ))}
    </div>
  )
}

export const projects = defineFixture({ width: 300, render: () => <Rows /> })

export const menu = defineFixture({
  width: 300,
  interact: async (frame) => {
    const row = frame.querySelector<HTMLElement>(
      'button[aria-label="Plan the launch week with every team lead"]'
    )
    row?.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 200, button: 2 })
    )
    await new Promise((resolve) => setTimeout(resolve, 150))
  },
  render: () => <Rows />
})
