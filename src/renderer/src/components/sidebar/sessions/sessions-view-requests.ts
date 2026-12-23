// Answers a phone's Sessions view from this window: the Sessions list publishes what it shows, and
// cloud sessions are listed and opened the way their sidebar rows do it.

import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store/index'
import type { ClaudeCloudSessionList } from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import type { ClaudeRemoteSessionDetails } from '../../../../../shared/claude-remote/claude-remote-session-types'
import type {
  SessionsViewCloudProfile,
  SessionsViewProfile,
  SessionsViewReply,
  SessionsViewRequest
} from '../../../../../shared/sessions-view/sessions-view-types'
import { sessionsViewGroups, type SessionsViewSources } from './sessions-view-snapshot'
import type { SidebarSessionsGroup } from './sidebar-sessions-groups'
import { currentClaudeDesktopProfileNames } from '../../status-bar/accounts/claude-desktop-profile-names'
import { claudeArtifactAccount } from '../../native-chat/tools/artifacts/use-claude-artifact-account'
import { existingClaudeArtifactBrowserProfile } from '../../native-chat/tools/artifacts/claude-artifact-browser'
import {
  cloudSessionProfiles,
  cloudTitleMatches,
  orcaClaudeAccountIdForLogin
} from './sidebar-cloud-sessions'
import { ALL_PROFILES, shortProfileLabels } from './sidebar-profile-filter'
import { cloudProjectName } from './use-cloud-session-details'
import { IDLE_CLOUD_ROW, type CloudRowState } from './use-cloud-row-state'
import { currentRemoteClaudeChats, remoteClaudeChatForRow } from './remote-claude-chats'
import { openRemoteClaudeSession } from './open-remote-claude-session'
import { dropRemoteClaudeRowChat } from './use-redownload-remote-claude-session'
import { nestCloudSessions } from './sidebar-cloud-nesting'
import { prepareSessionResume, type PrepareResumeDeps } from './sessions-view-prepare-resume'

type Published = {
  /** The list's groups and how to read each row; null until the list first shows. */
  list: { groups: readonly SidebarSessionsGroup[]; sources: SessionsViewSources; at: number } | null
  profiles: readonly { id: string; label: string }[]
  rowState: (profileId: string, title: string) => CloudRowState
  activeWorktreeId: string | null
}

let published: Published = {
  list: null,
  profiles: [],
  rowState: () => IDLE_CLOUD_ROW,
  activeWorktreeId: null
}
let installed = false
const publishWaiters = new Set<() => void>()

/** What the Sessions list shows now; it calls this whenever that changes. */
export function publishSessionsView(next: Published): void {
  published = next
  // Each waiter removes itself as it wakes, which a Set's iteration allows.
  for (const wake of publishWaiters) {
    wake()
  }
}

/** True on the list's next publish; false once `ms` pass without one. */
function nextPublish(ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const wake = (): void => {
      clearTimeout(timer)
      publishWaiters.delete(wake)
      resolve(true)
    }
    const timer = setTimeout(() => {
      publishWaiters.delete(wake)
      resolve(false)
    }, ms)
    publishWaiters.add(wake)
  })
}

const PREPARE_DEPS: PrepareResumeDeps = {
  list: () => published.list,
  nextPublish,
  now: () => Date.now(),
  pathsExist: (paths) =>
    window.api.shell.pathsExist?.(paths) ?? Promise.resolve(paths.map(() => false)),
  findClaudeTranscript: (sessionId) => window.api.sessionLinks.findClaudeTranscript({ sessionId }),
  repos: () => useAppStore.getState().repos,
  addProject: (folder, kind) =>
    useAppStore.getState().addRepoPath(folder, kind, { runtimeEnvironmentId: null }),
  loadWorkspaces: (repoId) => useAppStore.getState().fetchWorktrees(repoId)
}
// Two phones asking for one row share one answer, so its folder is added once.
const preparing = new Map<string, Promise<SessionsViewReply>>()

function prepareResume(rowId: string): Promise<SessionsViewReply> {
  const running = preparing.get(rowId)
  if (running) {
    return running
  }
  const work = prepareSessionResume(rowId, PREPARE_DEPS).finally(() => preparing.delete(rowId))
  preparing.set(rowId, work)
  return work
}

function cloudRowStateName(
  state: CloudRowState
): SessionsViewCloudProfile['sessions'][number]['state'] {
  if (state.needsYou) {
    return 'needs-you'
  }
  if (state.working) {
    return 'working'
  }
  return state.unread ? 'unread' : null
}

/** How claude.ai says a session is doing, for a row with no chat here. */
function detailState(
  detail: ClaudeRemoteSessionDetails | null
): SessionsViewCloudProfile['sessions'][number]['state'] {
  if (detail?.needsYou) {
    return 'needs-you'
  }
  if (detail?.working) {
    return 'working'
  }
  return detail?.unread ? 'unread' : null
}

async function readDetails(accountKey: string): Promise<ClaudeRemoteSessionDetails[]> {
  const browser = await existingClaudeArtifactBrowserProfile(accountKey).catch(() => null)
  if (!browser) {
    return []
  }
  const details = await window.api.sessionLinks
    .remoteClaudeSessionDetails({ partition: browser.partition })
    .catch(() => null)
  return details ?? []
}

async function cloudProfiles(): Promise<SessionsViewCloudProfile[]> {
  const names = currentClaudeDesktopProfileNames()
  const shown = cloudSessionProfiles(published.profiles, ALL_PROFILES, names.loginByProfileId)
  return Promise.all(
    shown.map(async (profile): Promise<SessionsViewCloudProfile> => {
      const account = claudeArtifactAccount(orcaClaudeAccountIdForLogin(profile.login), null, names)
      const [list, details] = await Promise.all([
        window.api.sessionLinks
          .listClaudeCloudSessions({ profileId: profile.id })
          .catch((error: unknown): ClaudeCloudSessionList => ({
            status: 'error',
            message: error instanceof Error ? error.message : String(error)
          })),
        readDetails(account.key)
      ])
      const chats = currentRemoteClaudeChats()
      const detailOf = (title: string): ClaudeRemoteSessionDetails | null =>
        details.find((entry) => cloudTitleMatches(entry.title, title)) ?? null
      return {
        id: profile.id,
        label: profile.label || account.who,
        problem:
          list.status === 'needs-trust'
            ? translate(
                'sidebar.sessions.cloudPhoneTrust',
                'Open Cloud sessions in Orca on the computer once to let Claude list them.'
              )
            : list.status === 'error'
              ? list.message
              : null,
        sessions:
          list.status !== 'ok'
            ? []
            : nestCloudSessions(list.sessions, (session) => detailOf(session.title)).map(
                ({ session, depth }) => {
                  const detail = detailOf(session.title)
                  const linked = remoteClaudeChatForRow(chats, profile.id, session.title)
                  return {
                    title: session.title,
                    project: detail ? cloudProjectName(detail) : null,
                    depth,
                    fork: detail?.fork ?? false,
                    origin: session.origin,
                    updated: session.updated,
                    model: detail?.model ?? null,
                    effort: detail?.effort ?? null,
                    context: detail?.context ?? null,
                    state:
                      cloudRowStateName(published.rowState(profile.id, session.title)) ??
                      detailState(detail),
                    chat: linked
                      ? { sessionId: linked.chat.sessionId, workspaceId: linked.chat.workspaceId }
                      : null
                  }
                }
              )
      }
    })
  )
}

async function openCloud(profileId: string, title: string): Promise<SessionsViewReply> {
  const names = currentClaudeDesktopProfileNames()
  const profile = cloudSessionProfiles(
    published.profiles,
    ALL_PROFILES,
    names.loginByProfileId
  ).find((entry) => entry.id === profileId)
  if (!profile) {
    return {
      kind: 'error',
      message: translate(
        'sidebar.sessions.cloudPhoneNoProfile',
        'That Claude profile is not on the computer.'
      )
    }
  }
  const opened = await openRemoteClaudeSession({
    profileId,
    title,
    activeWorktreeId: published.activeWorktreeId,
    account: claudeArtifactAccount(orcaClaudeAccountIdForLogin(profile.login), null, names),
    background: true
  })
  return opened.kind === 'opened'
    ? { kind: 'open-cloud', chat: { sessionId: opened.sessionId, workspaceId: opened.workspaceId } }
    : { kind: 'error', message: opened.message }
}

/** The sidebar menu's "Download again", asked from a phone, which confirms it there. */
async function redownloadCloud(profileId: string, title: string): Promise<SessionsViewReply> {
  const failure = await dropRemoteClaudeRowChat(profileId, title)
  return failure === null ? openCloud(profileId, title) : { kind: 'error', message: failure }
}

/** The profiles the sidebar's switch offers, with the short names it shows. */
function switchProfiles(profiles: Published['profiles']): SessionsViewProfile[] {
  const short = shortProfileLabels(profiles.map((profile) => profile.label))
  return profiles.map((profile, index) => ({
    id: profile.id,
    label: profile.label,
    short: short[index] ?? profile.label
  }))
}

function answer(request: SessionsViewRequest): Promise<SessionsViewReply> {
  if (request.kind === 'snapshot') {
    const list = published.list
    return Promise.resolve({
      kind: 'snapshot',
      snapshot: list
        ? {
            groups: sessionsViewGroups(list.groups, list.sources),
            profiles: switchProfiles(published.profiles),
            takenAt: list.at
          }
        : null
    })
  }
  if (request.kind === 'cloud') {
    return cloudProfiles().then((profiles) => ({ kind: 'cloud', profiles }))
  }
  if (request.kind === 'redownload-cloud') {
    return redownloadCloud(request.profileId, request.title)
  }
  if (request.kind === 'prepare-resume') {
    return prepareResume(request.rowId)
  }
  return openCloud(request.profileId, request.title)
}

/** Starts answering phones; once per window. */
export function installSessionsViewRequests(): void {
  const api = window.api?.sessionLinks
  if (installed || !api?.onSessionsViewRequest) {
    return
  }
  installed = true
  api.onSessionsViewRequest(({ requestId, request }) => {
    void answer(request)
      .catch((error: unknown): SessionsViewReply => ({
        kind: 'error',
        message: error instanceof Error ? error.message : String(error)
      }))
      .then((reply) => api.replySessionsView({ requestId, reply }))
  })
}
