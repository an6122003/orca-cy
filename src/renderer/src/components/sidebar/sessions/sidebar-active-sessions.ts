// Sessions that are working or waiting on the person go to the top of their folder, and their
// folders to the top of the list, under Pinned.
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { SidebarSessionInfo } from './sidebar-session-info'
import { SIDEBAR_SESSIONS_PINNED_KEY, type SidebarSessionsGroup } from './sidebar-sessions-groups'

export type SidebarSessionActivity = 'working' | 'needs-you' | null

/** What a row glows for: the person is needed, or the agent is working. */
export function sessionActivity(
  info: Pick<SidebarSessionInfo, 'attention' | 'state'>
): SidebarSessionActivity {
  if (info.attention === 'needs-you') {
    return 'needs-you'
  }
  return info.state === 'working' ? 'working' : null
}

function stableActiveFirst<T>(items: readonly T[], active: (item: T) => boolean): T[] {
  return [...items.filter(active), ...items.filter((item) => !active(item))]
}

/** Moves working and needs-you rows (or rows with such a sub-session) first in each group, and
 *  groups holding one first in the list; Pinned stays on top, the rest keep their order. */
export function activeSessionsFirst(
  groups: readonly SidebarSessionsGroup[],
  isActive: (session: AiVaultSession) => boolean
): SidebarSessionsGroup[] {
  const ordered = groups.map((group) => {
    const memo = new Map<string, boolean>()
    const familyActive = (row: AiVaultSession, seen: Set<string>): boolean => {
      const known = memo.get(row.id)
      if (known !== undefined) {
        return known
      }
      seen.add(row.id)
      const active =
        isActive(row) ||
        (group.children.get(row.sessionId) ?? []).some(
          (child) => !seen.has(child.id) && familyActive(child, seen)
        )
      memo.set(row.id, active)
      return active
    }
    const isFamilyActive = (row: AiVaultSession): boolean => familyActive(row, new Set())
    const sessions = stableActiveFirst(group.sessions, isFamilyActive)
    const children = new Map(
      [...group.children].map(([parent, rows]) => [parent, stableActiveFirst(rows, isFamilyActive)])
    )
    return { group: { ...group, sessions, children }, active: sessions.some(isFamilyActive) }
  })
  const pinned = ordered.filter(({ group }) => group.key === SIDEBAR_SESSIONS_PINNED_KEY)
  const rest = ordered.filter(({ group }) => group.key !== SIDEBAR_SESSIONS_PINNED_KEY)
  return [...pinned, ...stableActiveFirst(rest, ({ active }) => active)].map(({ group }) => group)
}
