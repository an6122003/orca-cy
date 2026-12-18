import React from 'react'
import { ChevronDown, CornerDownRight, GitFork, MoreHorizontal } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import type { AgentDotState } from '@/components/agent/status/AgentStateDot'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { ClaudeDesktopPullRequest } from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import { SidebarSessionPullRequests } from './SidebarSessionPullRequests'
import { SidebarSessionBotMarks } from './SidebarBotMarks'
import { SidebarSessionAge } from './SidebarSessionAge'
import type { SidebarSessionActivity } from './sidebar-active-sessions'
import { SessionActionMenuItems } from '../../right-sidebar/ai-vault/session-list/AiVaultSessionActionMenuItems'
import { formatTimeAgo } from '../../right-sidebar/ai-vault/session-list/ai-vault-session-time'
import { useAiVaultSessionDisplayTitle } from '../../right-sidebar/ai-vault/session-list/use-ai-vault-session-display-title'
import type { AiVaultOriginalPaneTarget } from '../../right-sidebar/ai-vault/session-actions/ai-vault-original-pane'
import {
  SidebarSessionLinkMenuItems,
  type SidebarSessionLinkActions
} from './SidebarSessionLinkMenuItems'

export type SidebarSessionRowActions = {
  open: (() => void) | null
  /** Says where a click goes when it is not an Orca chat, as the row's tooltip. */
  openHint?: string
  menu: Omit<React.ComponentProps<typeof SessionActionMenuItems>, 'menuKind'>
  links: SidebarSessionLinkActions
}

export type SidebarSubSessions = { count: number; open: boolean; onToggle: () => void }

// Each nesting level indents a sub-session by this much, past the row's own 8px.
const INDENT_PX = 16
const ROW_PAD_PX = 8
// Controls over the row-wide open button take clicks themselves.
const CONTROL = 'pointer-events-auto relative z-10'

/** The dot at a row's end, as Claude Desktop shows it: orange when it waits on the person, blue for
 *  a reply they haven't read, a pulse while it works. */
export function StateDot({
  needsYou,
  unread,
  working,
  label
}: {
  needsYou: boolean
  unread: boolean
  working: boolean
  label: string
}): React.JSX.Element | null {
  if (!needsYou && !unread && !working) {
    return null
  }
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        'block size-2 shrink-0 rounded-full',
        needsYou
          ? 'bg-agent-question'
          : unread
            ? 'bg-unread'
            : 'bg-agent-working agent-working-pulse'
      )}
    />
  )
}

/** A session as Claude Desktop's sidebar draws it: one line with its app's icon, its title, a chevron when it has
 *  sub-sessions, its pull request, and a dot when it needs the person or has news, else how long ago
 *  it last ran. The whole row
 *  opens it; "…" and right-click hold the rest. Sub-sessions sit indented under their parent. */
export const SidebarSessionRow = React.memo(function SidebarSessionRow({
  session,
  liveState,
  unread,
  needsYou,
  activity,
  profileNumber,
  appLabel,
  statusLine,
  remoteHost,
  desktopTitle,
  pullRequests,
  depth,
  fork = false,
  subSessions,
  originalPaneTarget,
  actions
}: {
  session: AiVaultSession
  liveState: AgentDotState | null
  /** The agent answered after the person last looked, here or in Claude Desktop. */
  unread: boolean
  needsYou: boolean
  /** Working or waiting on the person: the row glows and its title shimmers while working. */
  activity: SidebarSessionActivity
  /** A second (or later) Claude Desktop profile's number, shown on the app icon. */
  profileNumber: number | null
  /** The app (and Desktop profile) it belongs to, e.g. "Claude Second". */
  appLabel: string
  statusLine: string | null
  /** The SSH host a Desktop session runs on. */
  remoteHost: string | null
  /** Claude Desktop's title, the one the person knows the session by there. */
  desktopTitle: string | null
  pullRequests: readonly ClaudeDesktopPullRequest[]
  /** How many parents it sits under. */
  depth: number
  /** Forked from its parent rather than started by it. */
  fork?: boolean
  subSessions: SidebarSubSessions | null
  originalPaneTarget: AiVaultOriginalPaneTarget | null
  actions: SidebarSessionRowActions
}): React.JSX.Element {
  const t = useTranslate()
  const { title } = useAiVaultSessionDisplayTitle(session, originalPaneTarget)
  const label =
    desktopTitle?.trim() ||
    title.trim() ||
    session.lastUserPrompt?.trim() ||
    t('sidebar.sessions.untitled', 'Untitled session')
  const updatedMs = Date.parse(session.updatedAt ?? session.modifiedAt ?? '')
  const working = liveState === 'working'
  const stateLabel = needsYou
    ? t('sidebar.sessions.needsYou', 'Needs you')
    : unread
      ? t('sidebar.sessions.unread', 'Unread reply')
      : t('sidebar.sessions.working', 'Working…')
  // What the row leaves out shows on hover: where it is from, when, and what it last did.
  const tooltip = [
    label,
    [appLabel, remoteHost, Number.isFinite(updatedMs) ? formatTimeAgo(updatedMs, t) : null]
      .filter(Boolean)
      .join(' · '),
    statusLine,
    actions.openHint
  ]
    .filter(Boolean)
    .join('\n')
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          data-sidebar-session-row={session.id}
          data-sidebar-session-depth={depth > 0 ? depth : undefined}
          data-sidebar-session-activity={activity ?? undefined}
          className={cn(
            'group/session-row relative flex h-8 min-w-0 items-center gap-1 rounded-lg pr-1.5 hover:bg-sidebar-accent',
            activity === 'needs-you' && 'bg-agent-question/10',
            activity === 'working' && 'bg-agent-working/10'
          )}
          style={{ paddingLeft: depth > 0 ? ROW_PAD_PX + (depth - 1) * INDENT_PX + 2 : ROW_PAD_PX }}
        >
          <button
            type="button"
            aria-label={actions.openHint ? `${label}. ${actions.openHint}` : label}
            title={tooltip}
            className="absolute inset-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
            disabled={!actions.open}
            onClick={() => actions.open?.()}
          />
          {depth > 0 ? (
            <span
              aria-hidden
              title={fork ? t('sidebar.sessions.forkMark', 'Fork') : undefined}
              className="pointer-events-none relative mr-1 flex size-3.5 shrink-0 items-center justify-center text-muted-foreground"
            >
              {fork ? <GitFork className="size-3" /> : <CornerDownRight className="size-3" />}
            </span>
          ) : null}
          <span
            aria-hidden
            className={cn(
              'pointer-events-none relative flex size-4 shrink-0 items-center justify-center',
              profileNumber ? 'mr-2' : 'mr-1',
              !actions.open && 'opacity-60'
            )}
          >
            <AgentIcon agent={session.agent} size={14} />
            {profileNumber ? (
              <span
                data-sidebar-session-profile={profileNumber}
                className="absolute -right-1.5 -bottom-1 flex h-3 min-w-3 items-center justify-center rounded-full bg-sidebar px-[2px] text-[9px] leading-none font-bold text-foreground ring-1 ring-border"
              >
                {profileNumber}
              </span>
            ) : null}
          </span>
          <span
            data-glow={activity ?? undefined}
            className={cn(
              'pointer-events-none relative min-w-0 truncate text-[14px] text-foreground',
              activity && 'sidebar-session-glow font-medium',
              activity === 'needs-you' && 'text-agent-question-text',
              activity === 'working' && 'shimmer motion-reduce:animate-none',
              !actions.open && 'opacity-60'
            )}
          >
            {label}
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
              className={cn(
                CONTROL,
                'flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground'
              )}
            >
              <ChevronDown
                className={cn('size-3.5 transition-transform', !subSessions.open && '-rotate-90')}
              />
            </button>
          ) : null}
          <SidebarSessionBotMarks
            attachedIds={actions.links.bots.filter((bot) => bot.attached).map((bot) => bot.id)}
            title={(names) => t('sidebar.sessions.givenToBots', 'Given to {{names}}', { names })}
          />
          {pullRequests.length > 0 ? (
            <span className={CONTROL}>
              <SidebarSessionPullRequests pullRequests={pullRequests} />
            </span>
          ) : null}
          <span className="min-w-2 flex-1" />
          {/* The dot when it needs the person or has news, else when it last ran; "…" on hover. */}
          <span className="pointer-events-none relative flex h-5 min-w-5 shrink-0 items-center justify-center group-hover/session-row:hidden group-focus-within/session-row:hidden">
            {needsYou || unread || working ? (
              <StateDot needsYou={needsYou} unread={unread} working={working} label={stateLabel} />
            ) : (
              <SidebarSessionAge updatedMs={updatedMs} />
            )}
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={t('sidebar.sessions.actions', 'Session actions')}
                className={cn(
                  CONTROL,
                  'hidden size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-background/60 hover:text-foreground',
                  'group-hover/session-row:flex group-focus-within/session-row:flex data-[state=open]:flex'
                )}
              >
                <MoreHorizontal className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <SessionActionMenuItems menuKind="dropdown" {...actions.menu} />
              <SidebarSessionLinkMenuItems menuKind="dropdown" links={actions.links} />
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <SessionActionMenuItems menuKind="context" {...actions.menu} />
        <SidebarSessionLinkMenuItems menuKind="context" links={actions.links} />
      </ContextMenuContent>
    </ContextMenu>
  )
})
