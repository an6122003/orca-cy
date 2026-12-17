import { useSyncExternalStore } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'

// What the Agents tab shows: each computer's sessions (as its sidebar does by default) or the
// agents running across them. Kept on this phone.
export type HomeAgentsMode = 'sessions' | 'agents'

const STORAGE_KEY = 'orca.home.agentsMode'

let mode: HomeAgentsMode | null = null
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function notify(): void {
  listeners.forEach((listener) => listener())
}

function load(): void {
  loading ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      // A pick made before the read landed wins over the stored one.
      if (mode === null && (raw === 'sessions' || raw === 'agents')) {
        mode = raw
        notify()
      }
    })
    .catch(() => {})
}

function subscribe(listener: () => void): () => void {
  load()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const read = (): HomeAgentsMode => mode ?? 'sessions'

export function setHomeAgentsMode(next: HomeAgentsMode): void {
  mode = next
  notify()
  void AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {})
}

export function useHomeAgentsMode(): HomeAgentsMode {
  return useSyncExternalStore(subscribe, read, read)
}
