import { useSyncExternalStore } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'

// Whether a computer's list shows its sessions (as the desktop sidebar does by default) or its
// workspace cards; kept per computer on this phone, as the desktop keeps its own.
export type HostProjectsView = 'sessions' | 'workspaces'

const STORAGE_KEY = 'orca.hostList.projectsView'

let views: Record<string, HostProjectsView> = {}
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function notify(): void {
  listeners.forEach((listener) => listener())
}

function parse(raw: string | null): Record<string, HostProjectsView> {
  const read: Record<string, HostProjectsView> = {}
  try {
    const value: unknown = raw ? JSON.parse(raw) : {}
    if (value && typeof value === 'object') {
      for (const [hostId, view] of Object.entries(value)) {
        if (view === 'sessions' || view === 'workspaces') {
          read[hostId] = view
        }
      }
    }
  } catch {
    // An unreadable entry falls back to the default.
  }
  return read
}

function load(): void {
  loading ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      // A switch made before the read landed wins over the stored one.
      views = { ...parse(raw), ...views }
      notify()
    })
    .catch(() => {})
}

function subscribe(listener: () => void): () => void {
  load()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function setHostProjectsView(hostId: string, view: HostProjectsView): void {
  views = { ...views, [hostId]: view }
  notify()
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(views)).catch(() => {})
}

export function useHostProjectsView(hostId: string | undefined): HostProjectsView {
  const read = () => (hostId ? views[hostId] : undefined) ?? 'sessions'
  return useSyncExternalStore(subscribe, read, read)
}
