import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { AiVaultSessionListGroup } from '../../right-sidebar/ai-vault/session-list/ai-vault-session-filters'
import {
  folderName,
  type SidebarSessionInfo,
  type SidebarSessionsGroupLabels
} from './sidebar-session-info'
import { nestSidebarSessions, updatedMs } from './sidebar-sessions-nesting'

export { claudeDesktopLookup, type ClaudeDesktopProfileTarget } from './claude-desktop-lookup'
export { nestSidebarSessions } from './sidebar-sessions-nesting'
export {
  describeSidebarSession,
  isOrcaOwnedSession,
  type SidebarSessionInfo,
  type SidebarSessionsGroupLabels
} from './sidebar-session-info'

export const SIDEBAR_SESSIONS_PINNED_KEY = 'sessions:pinned'
export const SIDEBAR_SESSIONS_FOLDER_KEY_PREFIX = 'sessions:folder:'

/** A sidebar group: its top rows, with sub-sessions and forks nested under their parent row. */
export type SidebarSessionsGroup = AiVaultSessionListGroup & {
  /** Rows nested under each parent's `sessionId`, newest first; they are not in `sessions`. */
  children: ReadonlyMap<string, readonly AiVaultSession[]>
  /** Every row the group shows, nested ones included. */
  count: number
  /** The folder a folder group stands for; null for Pinned and project groups. */
  folder?: string | null
  /** The Orca project a project group stands for; its header can start a workspace there. */
  repoId?: string
}

/** Folder names as AllSeeing shows them; two folders with one name get their parent's name too. */
function folderLabels(folders: readonly string[]): Map<string, string> {
  const named = new Map<string, number>()
  for (const folder of folders) {
    named.set(folderName(folder), (named.get(folderName(folder)) ?? 0) + 1)
  }
  return new Map(
    folders.map((folder) => {
      const name = folderName(folder)
      if ((named.get(name) ?? 0) < 2) {
        return [folder, name]
      }
      const parent = folderName(folder.slice(0, folder.length - name.length))
      return [folder, parent ? `${parent}/${name}` : name]
    })
  )
}

function newestFirst(a: AiVaultSession, b: AiVaultSession): number {
  return updatedMs(b) - updatedMs(a)
}

/** The folder a row is filed under: its top-most listed parent's, so a family stays together as
 *  in Claude Desktop, whatever folder each sub-session started in. */
function familyFolders(
  rows: readonly AiVaultSession[],
  parents: ReadonlyMap<string, string | null>,
  folders: ReadonlyMap<string, string>
): Map<string, string> {
  const bySessionId = new Map(rows.map((row) => [row.sessionId, row]))
  const out = new Map<string, string>()
  for (const row of rows) {
    let root = row
    const seen = new Set([row.id])
    for (;;) {
      const parent = bySessionId.get(parents.get(root.id) ?? '')
      if (!parent || seen.has(parent.id)) {
        break
      }
      seen.add(parent.id)
      root = parent
    }
    out.set(row.id, folders.get(root.id) ?? '')
  }
  return out
}

function flatGroup(key: string, label: string, sessions: AiVaultSession[]): SidebarSessionsGroup {
  return { key, label, sessions, children: new Map(), count: sessions.length }
}

/** As Claude Desktop's sidebar: Pinned first, then one group per folder (Desktop's folder for its
 *  sessions), the group with the newest activity first, with sub-sessions nested under their
 *  parent. Sessions waiting on the person or with an unread reply stay in their folder and show a
 *  dot. Subagent transcripts, empty sessions and the ones Desktop leaves out (archived, side
 *  chats) are not shown. */
export function groupSidebarSessions(
  sessions: readonly AiVaultSession[],
  describe: (session: AiVaultSession) => SidebarSessionInfo,
  labels: Pick<SidebarSessionsGroupLabels, 'pinned' | 'noFolder'>
): SidebarSessionsGroup[] {
  const pinned: AiVaultSession[] = []
  const filed: AiVaultSession[] = []
  const parents = new Map<string, string | null>()
  const folders = new Map<string, string>()
  for (const session of sessions) {
    if (session.subagent || session.messageCount === 0) {
      continue
    }
    const info = describe(session)
    if (info.hidden) {
      continue
    }
    parents.set(session.id, info.parentSessionId)
    folders.set(session.id, info.folder ?? '')
    if (info.pinned) {
      pinned.push(session)
    } else {
      filed.push(session)
    }
  }

  const groups: SidebarSessionsGroup[] = []
  if (pinned.length > 0) {
    groups.push(flatGroup(SIDEBAR_SESSIONS_PINNED_KEY, labels.pinned, pinned.sort(newestFirst)))
  }

  const byFolder = new Map<string, AiVaultSession[]>()
  const familyFolder = familyFolders(filed, parents, folders)
  for (const session of filed) {
    const folder = familyFolder.get(session.id) ?? ''
    byFolder.set(folder, [...(byFolder.get(folder) ?? []), session])
  }
  const names = folderLabels([...byFolder.keys()].filter(Boolean))
  const folderGroups = [...byFolder.entries()].map(([folder, rows]) => {
    const nested = nestSidebarSessions(rows, (row) => parents.get(row.id) ?? null)
    return {
      key: `${SIDEBAR_SESSIONS_FOLDER_KEY_PREFIX}${folder}`,
      label: folder ? (names.get(folder) ?? folder) : labels.noFolder,
      folder: folder || null,
      sessions: nested.top,
      children: nested.children,
      count: rows.length,
      newest: nested.newest
    }
  })
  for (const { newest: _newest, ...group } of folderGroups.sort((a, b) => b.newest - a.newest)) {
    groups.push(group)
  }
  return groups
}
