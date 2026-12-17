// With several Claude Desktop profiles the sidebar can list one profile's sessions at a time, the
// way each Desktop window does.

import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { SidebarSessionsGroup } from './sidebar-sessions-groups'

export const ALL_PROFILES = 'all'

/** Keeps the rows `keep` accepts; a parent stays while one of its sub-sessions is kept. */
export function filterSessionGroups(
  groups: readonly SidebarSessionsGroup[],
  keep: (session: AiVaultSession) => boolean
): SidebarSessionsGroup[] {
  const out: SidebarSessionsGroup[] = []
  for (const group of groups) {
    const children = new Map<string, readonly AiVaultSession[]>()
    let count = 0
    const sessions = group.sessions.filter((session) => {
      const kept = (group.children.get(session.sessionId) ?? []).filter(keep)
      if (!keep(session) && kept.length === 0) {
        return false
      }
      if (kept.length > 0) {
        children.set(session.sessionId, kept)
      }
      count += 1 + kept.length
      return true
    })
    if (sessions.length > 0) {
      out.push({ ...group, sessions, children, count })
    }
  }
  return out
}

/** Profile names without the first word they all share ("Claude Original", "Claude Second" →
 *  "Original", "Second"), so the switch stays narrow; a name that is only that word stays whole. */
export function shortProfileLabels(labels: readonly string[]): string[] {
  const first = labels[0]?.split(/\s+/)[0]
  if (
    !first ||
    labels.length < 2 ||
    !labels.every((label) => label.startsWith(`${first} `) || label === first)
  ) {
    return [...labels]
  }
  return labels.map((label) => (label === first ? label : label.slice(first.length + 1).trim()))
}
