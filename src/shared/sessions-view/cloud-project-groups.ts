// Cloud sessions under the project they work in, as Claude's own list groups them. The desktop
// sidebar and the phone share it.

/** Claude Code's picker calls a session that runs on someone's computer this. */
export const REMOTE_CONTROL_ORIGIN = 'Remote Control'

export type CloudProjectGroup<Row> = {
  /** The repository (`owner/repo`); null for sessions claude.ai names none for. */
  repository: string | null
  /** The repository's name, with its owner only when two groups share the name; null as above. */
  label: string | null
  rows: Row[]
}

function shortName(repository: string): string {
  return repository.split('/').at(-1) ?? repository
}

/** Groups nested rows (each top-level row followed by what sits under it) by the top-level row's
 *  project. Projects keep the list's order, so the one last active leads; sessions without one
 *  come last. */
export function groupCloudRowsByProject<Row>(
  rows: readonly Row[],
  read: { depth: (row: Row) => number; repository: (row: Row) => string | null }
): CloudProjectGroup<Row>[] {
  const byRepository = new Map<string | null, Row[]>()
  let current: Row[] | null = null
  for (const row of rows) {
    if (!current || read.depth(row) === 0) {
      const repository = read.repository(row)
      current = byRepository.get(repository) ?? []
      byRepository.set(repository, current)
    }
    current.push(row)
  }
  const repositories = [...byRepository.keys()].filter((key) => key !== null)
  const names = repositories.map(shortName)
  const groups: CloudProjectGroup<Row>[] = repositories.map((repository) => {
    const name = shortName(repository)
    const shared = names.filter((other) => other === name).length > 1
    return {
      repository,
      label: shared ? repository : name,
      rows: byRepository.get(repository) ?? []
    }
  })
  const rest = byRepository.get(null)
  return rest ? [...groups, { repository: null, label: null, rows: rest }] : groups
}
