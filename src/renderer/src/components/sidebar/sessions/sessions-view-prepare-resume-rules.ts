// Which phone rows the computer can open by adding their folder to Orca first, and how that folder
// is added: kept pure, so the rows a phone sees and the request it sends agree.

import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import {
  createNormalizedPathInsideOrEqualMatcher,
  isRuntimePathAbsolute,
  normalizeRuntimePathForComparison,
  resolveRuntimePath
} from '../../../../../shared/file-access/cross-platform-path'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID,
  parseRoutableExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import type { AiVaultResumeInChatEligibility } from '../../right-sidebar/ai-vault/session-actions/ai-vault-session-resume-in-chat'
import { isClaudeDesktopOnlySession } from './claude-desktop-only-sessions'
import { isBotFolder, isHomeFolder } from './sidebar-session-folders'

// A `.git` this many folders up still makes the folder part of a Git project.
const MAX_GIT_DEPTH = 32

/** `/`, `C:\`, `\\server\share`: a whole disk or share is never added as a project. */
export function isFilesystemRoot(folder: string): boolean {
  const key = normalizeRuntimePathForComparison(folder.trim())
  return (
    key === '' || key === '/' || /^[a-z]:\/?$/i.test(key) || /^\/\/[^/]+(\/[^/]+)?\/?$/.test(key)
  )
}

/** A folder Orca may add as a project for a phone: absolute, on no bot, and not a disk's root. */
export function isAddableSessionFolder(folder: string | null | undefined): folder is string {
  const path = folder?.trim() ?? ''
  return path !== '' && isRuntimePathAbsolute(path) && !isFilesystemRoot(path) && !isBotFolder(path)
}

function isLocalSession(session: Pick<AiVaultSession, 'executionHostId'>): boolean {
  return parseRoutableExecutionHostId(session.executionHostId)?.kind === 'local'
}

/** Whether a phone can ask for the row: a Claude Desktop row whose transcript the scan left out
 *  (its folder is read from the transcript then), or a session on this computer that opens as a
 *  chat once a project holds the folder it recorded. */
export function canPrepareSessionResume(
  session: AiVaultSession,
  eligibility: AiVaultResumeInChatEligibility | null
): boolean {
  if (!isLocalSession(session)) {
    return false
  }
  if (isClaudeDesktopOnlySession(session)) {
    return session.agent === 'claude'
  }
  return (
    eligibility !== null &&
    !eligibility.available &&
    eligibility.reason === 'workspace' &&
    isAddableSessionFolder(session.cwd)
  )
}

/** The local project that already holds `folder` (the deepest one): it is reused, never added
 *  again. */
export function projectHoldingFolder<
  T extends Pick<Repo, 'path' | 'connectionId' | 'executionHostId'>
>(repos: readonly T[], folder: string): T | null {
  const key = normalizeRuntimePathForComparison(folder.trim())
  let best: T | null = null
  let bestLength = -1
  for (const repo of repos) {
    if (getRepoExecutionHostId(repo) !== LOCAL_EXECUTION_HOST_ID) {
      continue
    }
    const length = normalizeRuntimePathForComparison(repo.path).length
    if (length > bestLength && createNormalizedPathInsideOrEqualMatcher(repo.path)(key)) {
      best = repo
      bestLength = length
    }
  }
  return best
}

/** Where a `.git` would put `folder` in a Git project: in it and each folder above it, short of
 *  the home folder and the disk's root, which are never added as Git projects. */
export function gitMarkerPaths(folder: string): string[] {
  const markers: string[] = []
  let current = folder.trim()
  for (let depth = 0; depth < MAX_GIT_DEPTH; depth += 1) {
    if (isHomeFolder(current) || isFilesystemRoot(current)) {
      break
    }
    markers.push(resolveRuntimePath(current, '.git'))
    const parent = resolveRuntimePath(current, '..')
    if (normalizeRuntimePathForComparison(parent) === normalizeRuntimePathForComparison(current)) {
      break
    }
    current = parent
  }
  return markers
}

/** As the desktop adds a folder the person picks: a Git project when a `.git` holds it, else a
 *  folder project. The home folder is added as a folder, as a cloud session's chat adds it. */
export function projectKindFor(folder: string, markersFound: readonly boolean[]): 'git' | 'folder' {
  return !isHomeFolder(folder) && markersFound.some(Boolean) ? 'git' : 'folder'
}
