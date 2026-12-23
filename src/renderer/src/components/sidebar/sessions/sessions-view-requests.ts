// Answers a phone's Sessions view from this window: the Sessions list publishes what it shows.

import { useAppStore } from '@/store/index'
import type {
  SessionsViewProfile,
  SessionsViewReply,
  SessionsViewRequest
} from '../../../../../shared/sessions-view/sessions-view-types'
import { sessionsViewGroups, type SessionsViewSources } from './sessions-view-snapshot'
import type { SidebarSessionsGroup } from './sidebar-sessions-groups'
import {
  giveCloudForPhone,
  listCloudForPhone,
  openCloudForPhone,
  redownloadCloudForPhone,
  type SessionsViewCloudContext
} from './sessions-view-cloud-answers'
import { shortProfileLabels } from './sidebar-profile-filter'
import { IDLE_CLOUD_ROW } from './use-cloud-row-state'
import { prepareSessionResume, type PrepareResumeDeps } from './sessions-view-prepare-resume'

type Published = SessionsViewCloudContext & {
  /** The list's groups and how to read each row; null until the list first shows. */
  list: { groups: readonly SidebarSessionsGroup[]; sources: SessionsViewSources; at: number } | null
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
    return listCloudForPhone(published)
  }
  if (request.kind === 'redownload-cloud') {
    return redownloadCloudForPhone(published, request)
  }
  if (request.kind === 'give-cloud') {
    return giveCloudForPhone(published, request)
  }
  if (request.kind === 'prepare-resume') {
    return prepareResume(request.rowId)
  }
  return openCloudForPhone(published, request)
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
