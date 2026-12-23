import React from 'react'
import {
  ChevronDown,
  CornerDownRight,
  Download,
  GitFork,
  LoaderCircle,
  MoreHorizontal
} from 'lucide-react'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { cn } from '@/lib/class-names'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { ClaudeCloudSession } from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import { StateDot, type SidebarSubSessions } from './SidebarSessionRow'
import {
  SidebarSessionLinkMenuItems,
  type SidebarSessionLinkActions
} from './SidebarSessionLinkMenuItems'
import type { CloudRowState } from './use-cloud-row-state'
import type { ClaudeRemoteSessionDetails } from '../../../../../shared/claude-remote/claude-remote-session-types'
import { cloudDetailLines, cloudDetailSummary, cloudProjectName } from './use-cloud-session-details'

// Sub-sessions indent as session rows do, past the row's own 8px.
const INDENT_PX = 16
const ROW_PAD_PX = 8

/** One cloud session, marked like a session row: highlighted while its chat is on screen, glowing
 *  while it works or waits on the person, a spinner while it downloads, and its time otherwise,
 *  after the project it works in; hovered, the model it runs and how full its context is. Its menu
 *  downloads it again, opens it in the Claude app and gives it to a bot. */
export function SidebarCloudSessionRow({
  session,
  details,
  state,
  onOpen,
  onRedownload,
  links,
  depth = 0,
  subSessions = null
}: {
  session: ClaudeCloudSession
  /** What claude.ai reports about it; null until read. */
  details: ClaudeRemoteSessionDetails | null
  state: CloudRowState
  onOpen: () => void
  onRedownload: () => void
  links: SidebarSessionLinkActions
  /** How deep it sits under the session it was forked or started from. */
  depth?: number
  subSessions?: SidebarSubSessions | null
}): React.JSX.Element {
  const t = useTranslate()
  const { downloading } = state
  // Its chat here says how it is doing; otherwise claude.ai does, as Claude's own list shows it.
  const needsYou = state.needsYou || (details?.needsYou ?? false)
  const working = !needsYou && (state.working || (details?.working ?? false))
  const unread = !needsYou && !working && (state.unread || (details?.unread ?? false))
  const activity = state.activity ?? (needsYou ? 'needs-you' : working ? 'working' : null)
  const fork = details?.fork ?? false
  const stateLabel = needsYou
    ? t('sidebar.sessions.needsYou', 'Needs you')
    : unread
      ? t('sidebar.sessions.unread', 'Unread reply')
      : t('sidebar.sessions.working', 'Working…')
  const downloadingLabel =
    downloading === null
      ? null
      : t('sidebar.sessions.cloudRowDownloading', 'Downloading: {{count}} messages', {
          count: downloading
        })
  const showDot = needsYou || unread || working
  const summary = details ? cloudDetailSummary(details) : null
  // A sub-session works in its parent's project, which the parent's row names.
  const project = depth === 0 && details ? cloudProjectName(details) : null
  const redownload = t('sidebar.sessions.cloudRedownload', 'Download again')
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          data-sidebar-cloud-activity={activity ?? undefined}
          title={[
            session.title,
            `${session.origin} · ${session.updated}`,
            ...(details ? cloudDetailLines(details) : []),
            downloadingLabel
          ]
            .filter(Boolean)
            .join('\n')}
          className={cn(
            'group/cloud-row relative flex h-7 w-full min-w-0 items-center gap-1.5 rounded-md px-2 text-left text-[13px]',
            state.selected ? 'bg-sidebar-accent' : 'hover:bg-worktree-sidebar-accent/35',
            !state.selected && activity === 'needs-you' && 'bg-agent-question/10',
            !state.selected && activity === 'working' && 'bg-agent-working/10'
          )}
          style={depth > 0 ? { paddingLeft: ROW_PAD_PX + (depth - 1) * INDENT_PX + 2 } : undefined}
        >
          <button
            type="button"
            aria-current={state.selected ? 'page' : undefined}
            aria-label={session.title}
            onClick={onOpen}
            className="absolute inset-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {depth > 0 ? (
            <span
              aria-hidden
              title={fork ? t('sidebar.sessions.forkMark', 'Fork') : undefined}
              className="pointer-events-none relative flex size-3.5 shrink-0 items-center justify-center text-muted-foreground"
            >
              {fork ? <GitFork className="size-3" /> : <CornerDownRight className="size-3" />}
            </span>
          ) : null}
          <span
            aria-hidden
            className="pointer-events-none relative mr-0.5 flex size-4 shrink-0 items-center justify-center"
          >
            <AgentIcon agent="claude" size={14} />
          </span>
          <span
            className={cn(
              'pointer-events-none relative min-w-0 truncate',
              state.selected && 'font-medium text-foreground',
              activity && 'sidebar-session-glow font-medium',
              activity === 'needs-you' && 'text-agent-question-text',
              activity === 'working' && 'shimmer motion-reduce:animate-none'
            )}
          >
            {session.title}
          </span>
          {subSessions ? (
            <button
              type="button"
              aria-expanded={subSessions.open}
              aria-label={
                subSessions.open
                  ? t('sidebar.sessions.hideSubSessions', 'Hide {{count}} sub-sessions', {
                      count: subSessions.count
                    })
                  : t('sidebar.sessions.showSubSessions', 'Show {{count}} sub-sessions', {
                      count: subSessions.count
                    })
              }
              onClick={subSessions.onToggle}
              className="relative z-10 flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground"
            >
              <ChevronDown
                className={cn('size-3.5 transition-transform', !subSessions.open && '-rotate-90')}
              />
            </button>
          ) : null}
          <span className="flex-1" />
          {project ? (
            <span className="pointer-events-none relative max-w-[35%] shrink-0 truncate text-[11px] text-muted-foreground group-hover/cloud-row:hidden">
              {project}
            </span>
          ) : null}
          {downloading !== null ? (
            <span className="pointer-events-none relative flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
              <LoaderCircle aria-hidden className="size-3 animate-spin" />
              {downloading > 0 ? downloading : null}
            </span>
          ) : showDot ? (
            <span className="pointer-events-none relative flex size-4 shrink-0 items-center justify-center">
              <StateDot needsYou={needsYou} unread={unread} working={working} label={stateLabel} />
            </span>
          ) : (
            <span className="pointer-events-none relative shrink-0 text-[11px] text-muted-foreground">
              <span className={summary ? 'group-hover/cloud-row:hidden' : undefined}>
                {session.updated}
              </span>
              {summary ? (
                <span className="hidden group-hover/cloud-row:inline">{summary}</span>
              ) : null}
            </span>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={t('sidebar.sessions.cloudRowActions', 'Cloud session actions')}
                className="relative hidden size-5 shrink-0 items-center justify-center rounded text-muted-foreground group-hover/cloud-row:flex hover:bg-background/60 hover:text-foreground data-[state=open]:flex"
              >
                <MoreHorizontal className="size-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onRedownload}>
                <Download className="size-3.5" />
                {redownload}
              </DropdownMenuItem>
              <SidebarSessionLinkMenuItems menuKind="dropdown" links={links} />
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={onRedownload}>
          <Download className="size-3.5" />
          {redownload}
        </ContextMenuItem>
        <SidebarSessionLinkMenuItems menuKind="context" links={links} />
      </ContextMenuContent>
    </ContextMenu>
  )
}
