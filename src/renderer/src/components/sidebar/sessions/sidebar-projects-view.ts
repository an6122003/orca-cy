// Whether Projects lists sessions (as Claude Desktop does) or Orca's workspace cards; kept per computer.
import { useSyncExternalStore } from 'react'

export type SidebarProjectsView = 'sessions' | 'workspaces'

const STORAGE_KEY = 'orca.sidebar.projectsView'
const CHANGE_EVENT = 'orca:sidebar-projects-view'

function read(): SidebarProjectsView {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'workspaces' ? 'workspaces' : 'sessions'
  } catch {
    return 'sessions'
  }
}

function subscribe(listener: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}

export function useSidebarProjectsView(): SidebarProjectsView {
  return useSyncExternalStore(subscribe, read)
}

export function setSidebarProjectsView(view: SidebarProjectsView): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, view)
  } catch {
    // A private window without storage still switches for this session.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}
