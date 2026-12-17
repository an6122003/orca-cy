import React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { setSidebarProjectsView, type SidebarProjectsView } from './sidebar-projects-view'

const SidebarSessionsList = React.lazy(() => import('./SidebarSessionsList'))

/** Projects as Claude Desktop lists them: each project (or folder) with its sessions, newest
 *  activity first. Hidden, it keeps scanning so new Orca chats still reach Claude Desktop. */
export function SidebarSessionsPane({ hidden }: { hidden: boolean }): React.JSX.Element {
  return (
    <React.Suspense fallback={hidden ? null : <div className="min-h-0 flex-1" />}>
      <SidebarSessionsList showRows={!hidden} />
    </React.Suspense>
  )
}

/** The quiet switch under Projects between sessions and Orca's workspace cards. */
export function SidebarProjectsViewSwitch({
  view
}: {
  view: SidebarProjectsView
}): React.JSX.Element {
  const t = useTranslate()
  const next: SidebarProjectsView = view === 'sessions' ? 'workspaces' : 'sessions'
  return (
    <button
      type="button"
      data-sidebar-projects-view-switch={next}
      onClick={() => setSidebarProjectsView(next)}
      className="mx-2 mb-1 flex h-7 shrink-0 items-center rounded-md px-2 text-left text-[12px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
    >
      {next === 'workspaces'
        ? t('sidebar.sessions.showWorkspaces', 'Show workspaces instead')
        : t('sidebar.sessions.showSessions', 'Show sessions instead')}
    </button>
  )
}
