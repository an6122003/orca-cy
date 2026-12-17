import { useSyncExternalStore } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'

// Which Claude Desktop profile a computer's Sessions view shows on this phone: every profile, or
// one, as the desktop sidebar's switch chooses; kept per computer, apart from the desktop's choice.
export const ALL_SESSION_PROFILES = 'all'

const STORAGE_KEY = 'orca.sessionsView.profile'

let chosen: Record<string, string> = {}
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function notify(): void {
  listeners.forEach((listener) => listener())
}

function parse(raw: string | null): Record<string, string> {
  const read: Record<string, string> = {}
  try {
    const value: unknown = raw ? JSON.parse(raw) : {}
    if (value && typeof value === 'object') {
      for (const [hostId, profileId] of Object.entries(value)) {
        if (typeof profileId === 'string' && profileId !== '') {
          read[hostId] = profileId
        }
      }
    }
  } catch {
    // An unreadable entry falls back to every profile.
  }
  return read
}

function load(): void {
  loading ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      // A choice made before the read landed wins over the stored one.
      chosen = { ...parse(raw), ...chosen }
      notify()
    })
    .catch(() => {})
}

function subscribe(listener: () => void): () => void {
  load()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function setSessionsProfile(hostId: string, profileId: string): void {
  chosen = { ...chosen, [hostId]: profileId }
  notify()
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(chosen)).catch(() => {})
}

export function useSessionsProfile(hostId: string | undefined): string {
  const read = () => (hostId ? chosen[hostId] : undefined) ?? ALL_SESSION_PROFILES
  return useSyncExternalStore(subscribe, read, read)
}
