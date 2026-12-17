// Cloud sessions nest the way Claude shows them: a fork or a session another one started sits
// under that session. claude.ai names the parent (`session_…`) in another spelling than the list
// (`cse_…`), so ids are compared without their prefix.

/** Past this depth nested rows stop indenting, as session rows do. */
export const MAX_CLOUD_DEPTH = 3

export type CloudTreeRow<T> = {
  session: T
  /** Its id, or null when claude.ai has not said; folds are kept by it. */
  key: string | null
  depth: number
  /** How many sessions sit directly under it. */
  children: number
}

function bareId(id: string): string {
  return id.replace(/^[a-z]+_/, '')
}

/** The list in order with each session's sub-sessions right under it; a session whose parent is
 *  not listed stays where it is. Sub-sessions of a folded key are left out. */
export function nestCloudSessions<T>(
  sessions: readonly T[],
  idsOf: (session: T) => { id: string | null; parentId: string | null } | null,
  folded: ReadonlySet<string> = new Set()
): CloudTreeRow<T>[] {
  const keys = sessions.map((session) => idsOf(session)?.id ?? null)
  const indexById = new Map<string, number>()
  keys.forEach((key, index) => {
    if (key && !indexById.has(bareId(key))) {
      indexById.set(bareId(key), index)
    }
  })
  const parentOf = sessions.map((session, index) => {
    const parentId = idsOf(session)?.parentId
    const parent = parentId ? indexById.get(bareId(parentId)) : undefined
    return parent === undefined || parent === index ? null : parent
  })
  // A loop of parents (never expected) is broken by treating its sessions as top-level.
  const rooted = sessions.map((_, index) => {
    const seen = new Set<number>([index])
    for (let at = parentOf[index]; at !== null; at = parentOf[at]) {
      if (seen.has(at)) {
        return false
      }
      seen.add(at)
    }
    return true
  })
  const childrenOf = new Map<number, number[]>()
  parentOf.forEach((parent, index) => {
    if (parent !== null && rooted[index]) {
      childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), index])
    }
  })
  const out: CloudTreeRow<T>[] = []
  const visit = (index: number, depth: number): void => {
    const children = childrenOf.get(index) ?? []
    const key = keys[index]
    out.push({
      session: sessions[index],
      key,
      depth: Math.min(depth, MAX_CLOUD_DEPTH),
      children: children.length
    })
    if (key && folded.has(key)) {
      return
    }
    for (const child of children) {
      visit(child, depth + 1)
    }
  }
  sessions.forEach((_, index) => {
    if (parentOf[index] === null || !rooted[index]) {
      visit(index, 0)
    }
  })
  return out
}
