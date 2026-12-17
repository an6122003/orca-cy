import type {
  MobileSessionsViewCloudProfile,
  MobileSessionsViewGroup,
  MobileSessionsViewRow
} from './sessions-view-operations'

// One Claude Desktop profile's sessions, as the desktop sidebar's switch shows them: a session
// stays while that profile lists it, and a parent stays while one of its sub-sessions does.

function listedBy(row: MobileSessionsViewRow, profileId: string): boolean {
  // A computer too old to say which profiles list a row keeps every row.
  return row.profileIds === undefined || row.profileIds.includes(profileId)
}

function rowsOf(
  rows: readonly MobileSessionsViewRow[],
  profileId: string
): MobileSessionsViewRow[] {
  const kept: MobileSessionsViewRow[] = []
  let parent: MobileSessionsViewRow | null = null
  let children: MobileSessionsViewRow[] = []
  const close = () => {
    if (parent && (listedBy(parent, profileId) || children.length > 0)) {
      kept.push(parent, ...children)
    }
  }
  for (const row of rows) {
    if (row.nested) {
      if (listedBy(row, profileId)) {
        children.push(row)
      }
      continue
    }
    close()
    parent = row
    children = []
  }
  close()
  return kept
}

/** The groups as one profile shows them; null shows every profile's. */
export function groupsOfProfile(
  groups: readonly MobileSessionsViewGroup[],
  profileId: string | null
): MobileSessionsViewGroup[] {
  if (profileId === null) {
    return [...groups]
  }
  return groups
    .map((group) => ({ ...group, rows: rowsOf(group.rows, profileId) }))
    .filter((group) => group.rows.length > 0)
}

/** The cloud sections one profile shows: its own; null shows every profile's. */
export function cloudOfProfile(
  profiles: readonly MobileSessionsViewCloudProfile[],
  profileId: string | null
): MobileSessionsViewCloudProfile[] {
  return profileId === null ? [...profiles] : profiles.filter((profile) => profile.id === profileId)
}
