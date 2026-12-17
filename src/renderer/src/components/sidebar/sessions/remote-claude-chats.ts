// Which cloud sessions have a chat here and which are downloading, so their sidebar rows show
// the chat's state like any session's. Chats are remembered across restarts; downloads are not.

import { useSyncExternalStore } from 'react'
import { cloudTitleMatches } from './sidebar-cloud-sessions'

const CHATS_KEY = 'orca.sidebarSessions.remoteChats'

export type RemoteClaudeChat = {
  sessionId: string
  workspaceId: string
  /** The cloud row it was opened from: its profile and the title the row shows. */
  profileId: string | null
  title: string | null
}

export type RemoteClaudeDownload = { profileId: string; title: string; messages: number }

export type RemoteClaudeChats = {
  /** By the chat's Claude session id. */
  chats: Readonly<Record<string, RemoteClaudeChat>>
  downloads: readonly RemoteClaudeDownload[]
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function readChats(): Record<string, RemoteClaudeChat> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(CHATS_KEY) ?? '{}')
    if (typeof value !== 'object' || value === null) {
      return {}
    }
    const chats: Record<string, RemoteClaudeChat> = {}
    for (const [id, raw] of Object.entries(value)) {
      if (typeof raw !== 'object' || raw === null) {
        continue
      }
      const sessionId = 'sessionId' in raw ? text(raw.sessionId) : null
      const workspaceId = 'workspaceId' in raw ? text(raw.workspaceId) : null
      if (sessionId && workspaceId) {
        chats[id] = {
          sessionId,
          workspaceId,
          profileId: 'profileId' in raw ? text(raw.profileId) : null,
          title: 'title' in raw ? text(raw.title) : null
        }
      }
    }
    return chats
  } catch {
    return {}
  }
}

let current: RemoteClaudeChats = { chats: readChats(), downloads: [] }
const listeners = new Set<() => void>()

function publish(next: RemoteClaudeChats): void {
  current = next
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useRemoteClaudeChats(): RemoteClaudeChats {
  return useSyncExternalStore(subscribe, () => current)
}

export function remoteClaudeChat(providerSessionId: string): RemoteClaudeChat | null {
  return current.chats[providerSessionId] ?? null
}

/** The chats and downloads now, for a click rather than a render. */
export function currentRemoteClaudeChats(): RemoteClaudeChats {
  return current
}

function saveChats(chats: Record<string, RemoteClaudeChat>): void {
  try {
    localStorage.setItem(CHATS_KEY, JSON.stringify(chats))
  } catch {
    // Still shown until Orca restarts.
  }
  publish({ ...current, chats })
}

/** Remembers the row's chat, in place of one it had before (deleted, or downloaded again). */
export function rememberRemoteClaudeChat(providerSessionId: string, chat: RemoteClaudeChat): void {
  const chats: Record<string, RemoteClaudeChat> = {}
  for (const [id, other] of Object.entries(current.chats)) {
    const sameRow = chat.profileId !== null && other.profileId === chat.profileId
    if (!(sameRow && other.title === chat.title)) {
      chats[id] = other
    }
  }
  chats[providerSessionId] = chat
  saveChats(chats)
}

export function forgetRemoteClaudeChat(providerSessionId: string): void {
  const chats = { ...current.chats }
  delete chats[providerSessionId]
  saveChats(chats)
}

function sameRow(download: RemoteClaudeDownload, profileId: string, title: string): boolean {
  return download.profileId === profileId && download.title === title
}

/** Marks the row downloading with this many messages read; null clears it. */
export function setRemoteClaudeDownload(
  profileId: string,
  title: string,
  messages: number | null
): void {
  const others = current.downloads.filter((download) => !sameRow(download, profileId, title))
  publish({
    ...current,
    downloads: messages === null ? others : [...others, { profileId, title, messages }]
  })
}

/** The chat a cloud row opened, by its profile and the title the row shows. */
export function remoteClaudeChatForRow(
  state: RemoteClaudeChats,
  profileId: string,
  title: string
): { providerSessionId: string; chat: RemoteClaudeChat } | null {
  for (const [providerSessionId, chat] of Object.entries(state.chats)) {
    if (chat.profileId === profileId && cloudTitleMatches(chat.title, title)) {
      return { providerSessionId, chat }
    }
  }
  return null
}

export function remoteClaudeDownloadForRow(
  state: RemoteClaudeChats,
  profileId: string,
  title: string
): RemoteClaudeDownload | null {
  return state.downloads.find((download) => sameRow(download, profileId, title)) ?? null
}
