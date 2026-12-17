import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'

export function updatedMs(session: AiVaultSession): number {
  const time = session.updatedAt ? Date.parse(session.updatedAt) : Number.NaN
  return Number.isNaN(time) ? 0 : time
}

/** Puts each row whose parent is in the same list under that parent, as Claude Desktop's sidebar
 *  does; a parent sorts by the newest row under it. Rows in a loop stay at the top. */
export function nestSidebarSessions(
  rows: readonly AiVaultSession[],
  parentOf: (session: AiVaultSession) => string | null
): { top: AiVaultSession[]; children: Map<string, AiVaultSession[]>; newest: number } {
  const present = new Map(rows.map((row) => [row.sessionId, row]))
  const parentIn = (row: AiVaultSession): string | null => {
    const parent = parentOf(row)
    return parent && parent !== row.sessionId && present.has(parent) ? parent : null
  }
  const inLoop = (row: AiVaultSession): boolean => {
    let parent = parentIn(row)
    for (let step = 0; parent && step <= rows.length; step += 1) {
      if (parent === row.sessionId) {
        return true
      }
      const next = present.get(parent)
      parent = next ? parentIn(next) : null
    }
    return false
  }
  const top: AiVaultSession[] = []
  const children = new Map<string, AiVaultSession[]>()
  for (const row of rows) {
    const parent = parentIn(row)
    if (parent && !inLoop(row)) {
      children.set(parent, [...(children.get(parent) ?? []), row])
    } else {
      top.push(row)
    }
  }
  const newestUnder = new Map<string, number>()
  const newestOf = (row: AiVaultSession): number => {
    const known = newestUnder.get(row.sessionId)
    if (known !== undefined) {
      return known
    }
    newestUnder.set(row.sessionId, updatedMs(row))
    const newest = Math.max(updatedMs(row), ...(children.get(row.sessionId) ?? []).map(newestOf))
    newestUnder.set(row.sessionId, newest)
    return newest
  }
  const byNewest = (a: AiVaultSession, b: AiVaultSession): number => newestOf(b) - newestOf(a)
  for (const list of children.values()) {
    list.sort(byNewest)
  }
  top.sort(byNewest)
  return { top, children, newest: top[0] ? newestOf(top[0]) : 0 }
}
