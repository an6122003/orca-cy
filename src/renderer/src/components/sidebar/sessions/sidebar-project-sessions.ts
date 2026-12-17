// Projects and sessions in one list: folders that belong to an Orca project become that project's group.
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { SidebarSessionsGroup } from './sidebar-sessions-groups'
import { updatedMs } from './sidebar-sessions-nesting'

export const SIDEBAR_SESSIONS_PROJECT_KEY_PREFIX = 'sessions:project:'

/** An Orca project and the folders it covers: its checkout and each of its workspaces. */
export type SidebarProjectFolders = {
  readonly repoId: string
  readonly label: string
  readonly paths: readonly string[]
  /** Folders inside its paths belong to it too (a git checkout). A plain folder or the home
   *  folder claims only its own paths, or it would swallow every project under it. */
  readonly nested: boolean
}

function normalized(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+$/, '')
}

/** The project whose folder holds `folder`; the deepest match wins, so a project inside another
 *  project's checkout keeps its own sessions. */
function projectOf(
  folder: string,
  entries: readonly { path: string; project: SidebarProjectFolders }[]
): SidebarProjectFolders | null {
  const target = normalized(folder)
  return (
    entries.find(
      (entry) =>
        target === entry.path || (entry.project.nested && target.startsWith(`${entry.path}/`))
    )?.project ?? null
  )
}

function newestIn(group: SidebarSessionsGroup): number {
  const rows: AiVaultSession[] = [...group.sessions, ...[...group.children.values()].flat()]
  return Math.max(0, ...rows.map(updatedMs))
}

function familyNewest(group: SidebarSessionsGroup, session: AiVaultSession): number {
  const children = group.children.get(session.sessionId) ?? []
  return Math.max(updatedMs(session), ...children.map(updatedMs))
}

function projectGroup(
  project: SidebarProjectFolders,
  groups: readonly SidebarSessionsGroup[]
): SidebarSessionsGroup {
  const ranked = groups.flatMap((group) =>
    group.sessions.map((session) => ({ session, newest: familyNewest(group, session) }))
  )
  ranked.sort((a, b) => b.newest - a.newest)
  return {
    key: `${SIDEBAR_SESSIONS_PROJECT_KEY_PREFIX}${project.repoId}`,
    label: project.label,
    folder: null,
    repoId: project.repoId,
    sessions: ranked.map((entry) => entry.session),
    children: new Map(groups.flatMap((group) => [...group.children])),
    count: groups.reduce((sum, group) => sum + group.count, 0)
  }
}

/** Folds each folder group that lies in an Orca project into one group named for the project,
 *  then orders every folder and project group by its newest activity, as Claude Desktop does.
 *  Groups that stand for no folder (Pinned, No folder) keep their place: Pinned first, No folder
 *  where its newest activity puts it. */
export function mergeProjectSessionGroups(
  groups: readonly SidebarSessionsGroup[],
  projects: readonly SidebarProjectFolders[]
): SidebarSessionsGroup[] {
  const entries = projects
    .flatMap((project) => project.paths.map((path) => ({ path: normalized(path), project })))
    .filter((entry) => entry.path.length > 0)
    .sort((a, b) => b.path.length - a.path.length)
  const leading: SidebarSessionsGroup[] = []
  const ranked: SidebarSessionsGroup[] = []
  const owned = new Map<SidebarProjectFolders, SidebarSessionsGroup[]>()
  for (const group of groups) {
    if (group.folder === undefined) {
      leading.push(group)
      continue
    }
    const project = group.folder ? projectOf(group.folder, entries) : null
    if (!project) {
      ranked.push(group)
      continue
    }
    owned.set(project, [...(owned.get(project) ?? []), group])
  }
  for (const [project, projectGroups] of owned) {
    ranked.push(projectGroup(project, projectGroups))
  }
  ranked.sort((a, b) => newestIn(b) - newestIn(a))
  return [...leading, ...ranked]
}
