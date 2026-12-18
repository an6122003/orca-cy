// A phone opens a session whose folder is no Orca project yet: the folder is added here, as the
// desktop adds one the person picks (and as a cloud session's chat adds its own), the Sessions list
// republishes once its workspace loads, and the phone resumes the session in that workspace.

import { translate } from '@/i18n/i18n'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { ClaudeTranscriptLookup } from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import type { ShellPathExistence } from '../../../../../shared/file-access/path-existence-batch'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type {
  SessionsViewReply,
  SessionsViewResume
} from '../../../../../shared/sessions-view/sessions-view-types'
import type { AiVaultResumeInChatEligibility } from '../../right-sidebar/ai-vault/session-actions/ai-vault-session-resume-in-chat'
import type { SessionsViewSources } from './sessions-view-snapshot'
import type { SidebarSessionsGroup } from './sidebar-sessions-groups'
import { isClaudeDesktopOnlySession } from './claude-desktop-only-sessions'
import {
  canPrepareSessionResume,
  gitMarkerPaths,
  isAddableSessionFolder,
  projectHoldingFolder,
  projectKindFor
} from './sessions-view-prepare-resume-rules'

/** Once the folder is a project, the list republishes as its workspace loads; this long at most. */
export const PREPARE_SETTLE_MS = 30_000

type ProjectRepo = Pick<Repo, 'id' | 'path' | 'connectionId' | 'executionHostId'>
type Transcript = NonNullable<ClaudeTranscriptLookup>

export type PrepareResumeDeps = {
  /** The Sessions list as last published; null until it first shows. */
  list: () => { groups: readonly SidebarSessionsGroup[]; sources: SessionsViewSources } | null
  /** Settles true on the list's next publish, false once `ms` pass without one. */
  nextPublish: (ms: number) => Promise<boolean>
  now: () => number
  pathsExist: (paths: string[]) => Promise<readonly ShellPathExistence[]>
  findClaudeTranscript: (sessionId: string) => Promise<ClaudeTranscriptLookup>
  /** This computer's projects. */
  repos: () => readonly ProjectRepo[]
  /** Adds a folder of this computer as a project; null when it was not added. */
  addProject: (folder: string, kind: 'git' | 'folder') => Promise<ProjectRepo | null>
  loadWorkspaces: (repoId: string) => Promise<unknown>
}

function failure(message: string): SessionsViewReply {
  return { kind: 'error', message }
}

function findSession(groups: readonly SidebarSessionsGroup[], rowId: string) {
  for (const group of groups) {
    const match =
      group.sessions.find((session) => session.id === rowId) ??
      [...group.children.values()].flat().find((session) => session.id === rowId)
    if (match) {
      return match
    }
  }
  return null
}

/** The row as the list shows it now, read from its transcript when one was looked up. */
function currentRow(
  deps: PrepareResumeDeps,
  rowId: string,
  transcript: Transcript | null
): { session: AiVaultSession; eligibility: AiVaultResumeInChatEligibility } | null {
  const list = deps.list()
  const found = list ? findSession(list.groups, rowId) : null
  if (!list || !found) {
    return null
  }
  const session = transcript
    ? { ...found, cwd: transcript.cwd ?? found.cwd, filePath: transcript.path }
    : found
  return { session, eligibility: list.sources.resumeInChat(session) }
}

/** Adds `folder` as a project unless one already holds it; a message when it can't. */
async function ensureProject(folder: string, deps: PrepareResumeDeps): Promise<string | null> {
  const markers = gitMarkerPaths(folder)
  const found = await deps.pathsExist([folder, ...markers]).catch(() => null)
  if (found?.[0] !== true) {
    return translate(
      'sidebar.sessions.phoneFolderMissing',
      'This session’s folder isn’t on the computer anymore: {{folder}}',
      { folder }
    )
  }
  const kind = projectKindFor(
    folder,
    found.slice(1).map((answer) => answer === true)
  )
  const repo =
    projectHoldingFolder(deps.repos(), folder) ??
    (await deps.addProject(folder, kind).catch(() => null))
  if (!repo) {
    return translate(
      'sidebar.sessions.cloudNoWorkspace',
      'Orca could not add {{folder}} as a project for the chat.',
      { folder }
    )
  }
  await deps.loadWorkspaces(repo.id)
  return null
}

/** Waits for the list to show the session ready to resume, asking a host still reading its
 *  agents once. */
async function settle(
  deps: PrepareResumeDeps,
  rowId: string,
  transcript: Transcript | null,
  deadline: number
): Promise<SessionsViewResume | null> {
  let askedHost = false
  for (;;) {
    const row = currentRow(deps, rowId, transcript)
    if (row?.eligibility.available) {
      return { providerSessionId: row.session.sessionId, workspaceId: row.eligibility.workspaceId }
    }
    const waitForHost = row?.eligibility.available === false ? row.eligibility.waitForHost : null
    if (waitForHost && !askedHost) {
      askedHost = true
      void waitForHost()?.catch(() => undefined)
    }
    const left = deadline - deps.now()
    if (left <= 0 || !(await deps.nextPublish(left))) {
      return null
    }
  }
}

/** Answers a phone's `prepare-resume`: how the row resumes, after adding its folder if needed. */
export async function prepareSessionResume(
  rowId: string,
  deps: PrepareResumeDeps
): Promise<SessionsViewReply> {
  const list = deps.list()
  if (!list) {
    return failure(
      translate(
        'sidebar.sessions.phoneListNotShown',
        'Open the Sessions list in Orca on the computer once, then try again.'
      )
    )
  }
  const found = findSession(list.groups, rowId)
  if (!found) {
    return failure(
      translate(
        'sidebar.sessions.phoneSessionGone',
        'That session is no longer in the computer’s Sessions list.'
      )
    )
  }
  const opensOnComputer = translate(
    'sidebar.sessions.phoneOpensOnComputer',
    'This session opens only on the computer, in the app that started it.'
  )
  let transcript: Transcript | null = null
  if (isClaudeDesktopOnlySession(found)) {
    if (!canPrepareSessionResume(found, null)) {
      return failure(opensOnComputer)
    }
    transcript = await deps.findClaudeTranscript(found.sessionId)
    if (!transcript) {
      return failure(
        translate(
          'sidebar.sessions.phoneTranscriptDeleted',
          'Claude Code deleted this conversation’s file, so it can’t be opened anymore.'
        )
      )
    }
  }
  const first = currentRow(deps, rowId, transcript)
  if (first?.eligibility.available) {
    return {
      kind: 'prepare-resume',
      resume: { providerSessionId: found.sessionId, workspaceId: first.eligibility.workspaceId }
    }
  }
  if (!first || (!transcript && !canPrepareSessionResume(found, first.eligibility))) {
    return failure(opensOnComputer)
  }
  const folder = first.session.cwd?.trim() ?? ''
  if (!isAddableSessionFolder(folder)) {
    return failure(
      translate(
        'sidebar.sessions.phoneNoFolder',
        'This session has no folder Orca can open it in, so it opens only on the computer.'
      )
    )
  }
  const deadline = deps.now() + PREPARE_SETTLE_MS
  const problem = await ensureProject(folder, deps)
  if (problem) {
    return failure(problem)
  }
  const resume = await settle(deps, rowId, transcript, deadline)
  return resume
    ? { kind: 'prepare-resume', resume }
    : failure(
        translate(
          'sidebar.sessions.phoneStillBlocked',
          '{{folder}} is in Orca now, but the session still can’t open as a chat. Try again in a moment, or open it on the computer.',
          { folder }
        )
      )
}
