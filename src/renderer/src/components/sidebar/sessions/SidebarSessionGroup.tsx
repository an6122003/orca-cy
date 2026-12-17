import React from 'react'
import { ChevronDown, Plus } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { AiVaultOriginalPaneTarget } from '../../right-sidebar/ai-vault/session-actions/ai-vault-original-pane'
import { SidebarSessionRow, type SidebarSessionRowActions } from './SidebarSessionRow'
import type { SidebarSessionInfo, SidebarSessionsGroup } from './sidebar-sessions-groups'
import { sessionActivity } from './sidebar-active-sessions'
import { SidebarBotMarks } from './SidebarBotMarks'
import type { Bot } from '../../../../../shared/bot-types'

const NO_BOTS: readonly Bot[] = []

// Past this depth nested rows stop indenting, so long fork chains keep readable titles.
const MAX_INDENT_DEPTH = 3
// Desktop shows a folder's newest 20 sessions, then a Show more row.
export const SIDEBAR_SESSION_GROUP_PAGE = 20

export function SidebarSessionGroup({
  group,
  collapsed,
  onToggle,
  expanded,
  onExpand,
  foldedParents,
  onToggleParent,
  describe,
  getOriginalPaneTarget,
  getActions,
  onCreate,
  bots = NO_BOTS,
  mark
}: {
  group: SidebarSessionsGroup
  collapsed: boolean
  onToggle: () => void
  /** Every row shows, not only the newest page. */
  expanded: boolean
  onExpand: () => void
  /** Rows (by row id) whose sub-sessions the person folded away. */
  foldedParents: ReadonlySet<string>
  onToggleParent: (rowId: string) => void
  describe: (session: AiVaultSession) => SidebarSessionInfo
  getOriginalPaneTarget: (session: AiVaultSession) => AiVaultOriginalPaneTarget | null
  getActions: (session: AiVaultSession) => SidebarSessionRowActions
  /** Starts a workspace in the group's Orca project; absent for groups that are no project. */
  onCreate?: () => void
  /** Bots whose folders hold this group's folder. */
  bots?: readonly Bot[]
  /** The project's mark, or a folder icon, before the group's name. */
  mark?: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const rows = (sessions: readonly AiVaultSession[], depth: number): React.JSX.Element[] =>
    sessions.flatMap((session) => {
      const info = describe(session)
      const nested = group.children.get(session.sessionId) ?? []
      const folded = foldedParents.has(session.id)
      const row = (
        <SidebarSessionRow
          key={session.id}
          session={session}
          liveState={info.state}
          unread={info.unread}
          needsYou={info.attention === 'needs-you'}
          activity={sessionActivity(info)}
          profileNumber={info.desktopProfileNumber}
          appLabel={info.appLabel}
          statusLine={info.statusLine}
          remoteHost={info.remoteHost}
          desktopTitle={info.desktopTitle}
          pullRequests={info.pullRequests}
          depth={Math.min(depth, MAX_INDENT_DEPTH)}
          fork={info.fork}
          subSessions={
            nested.length > 0
              ? { count: nested.length, open: !folded, onToggle: () => onToggleParent(session.id) }
              : null
          }
          originalPaneTarget={getOriginalPaneTarget(session)}
          actions={getActions(session)}
        />
      )
      return folded ? [row] : [row, ...rows(nested, depth + 1)]
    })

  const pageSize = SIDEBAR_SESSION_GROUP_PAGE
  const hiddenRows = expanded ? 0 : Math.max(0, group.sessions.length - pageSize)
  const topRows = hiddenRows > 0 ? group.sessions.slice(0, pageSize) : group.sessions
  return (
    <div data-sidebar-session-group={group.key} className="mt-4 first:mt-1">
      <div className="group/session-group flex h-7 min-w-0 items-center pr-1.5">
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={onToggle}
          title={group.folder ?? undefined}
          className="flex h-7 min-w-0 items-center gap-1.5 rounded-md px-2 text-left text-[13px] font-semibold text-foreground/80 hover:text-foreground"
        >
          {mark ? (
            <span className="flex size-4 shrink-0 items-center justify-center">{mark}</span>
          ) : null}
          <span className="min-w-0 truncate">{group.label}</span>
          <ChevronDown
            className={cn(
              'size-3.5 shrink-0 text-muted-foreground transition-transform',
              collapsed && '-rotate-90'
            )}
          />
        </button>
        <SidebarBotMarks
          bots={bots}
          title={(names) =>
            t('sidebar.sessions.projectBots', '{{names}} works on this project', { names })
          }
        />
        <span className="flex-1" />
        {onCreate ? (
          <button
            type="button"
            aria-label={t('sidebar.sessions.newInProject', 'New workspace in {{name}}', {
              name: group.label
            })}
            title={t('sidebar.sessions.newInProject', 'New workspace in {{name}}', {
              name: group.label
            })}
            onClick={onCreate}
            className="hidden size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-sidebar-accent hover:text-foreground group-hover/session-group:flex focus-visible:flex"
          >
            <Plus className="size-3.5" />
          </button>
        ) : null}
      </div>
      {collapsed ? null : rows(topRows, 0)}
      {!collapsed && (hiddenRows > 0 || (expanded && group.sessions.length > pageSize)) ? (
        <button
          type="button"
          onClick={onExpand}
          className="h-8 w-full rounded-lg px-2 text-left text-[14px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
        >
          {hiddenRows > 0
            ? t('sidebar.sessions.showMore', 'Show {{count}} more', { count: hiddenRows })
            : t('sidebar.sessions.showFewer', 'Show fewer')}
        </button>
      ) : null}
    </div>
  )
}
