import {
  aiVaultAgentLabel,
  type AiVaultSession
} from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { agentListStatusNeedsYou } from '../../../../../shared/agent-status/presentation/agent-list-status'
import type {
  ClaudeDesktopPullRequest,
  ClaudeDesktopSessionEntry,
  ClaudeLiveSessionEntry
} from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import type { AgentDotState } from '@/components/agent/status/AgentStateDot'
import type { ClaudeDesktopLookup } from './claude-desktop-lookup'

export type SidebarSessionsGroupLabels = {
  pinned: string
  noFolder: string
  orca: string
  claudeCode: string
  claudeDesktop: string
  otherAccount: string
}

/** How one session shows in the sidebar, from Orca's panes, Claude Desktop and running `claude`. */
export type SidebarSessionInfo = {
  /** Archived in Claude Desktop. */
  hidden: boolean
  attention: 'needs-you' | 'reply' | null
  state: AgentDotState | null
  unread: boolean
  /** Where it lives, e.g. `claude-desktop:Claude-Second:…`, `orca`, `agent:codex`. */
  appKey: string
  /** The app (and Desktop profile or account) it belongs to, e.g. "Claude Second", "Codex". */
  appLabel: string
  /** The folder it is filed under: Desktop's (where it started; null for a scratch session),
   *  else the one it ran in. */
  folder: string | null
  /** Pinned in Claude Desktop. */
  pinned: boolean
  /** The SSH host it runs on, for a Desktop session on another computer. */
  remoteHost: string | null
  /** What it last did or is waiting on, in a line: Desktop's status, else its newest message. */
  statusLine: string | null
  inClaudeDesktop: boolean
  /** Every Desktop profile that lists it, the one that used it last first. */
  desktopProfileIds: string[]
  /** The profiles it shows under: those that list it, else the one signed in to its account, so an
   *  Orca chat shows in its profile before Desktop adds it. */
  profileIds: string[]
  /** Which Desktop profile it belongs to, counting Desktop's own as 1, when that is not 1: the
   *  row marks a second profile's sessions with a small "2". */
  desktopProfileNumber: number | null
  /** Each listing profile's own record of it (`local_…`), which opens it there. */
  desktopIdByProfile: ReadonlyMap<string, string>
  /** The title Claude Desktop shows for it. */
  desktopTitle: string | null
  /** The session it was started or forked from, when Desktop records one. */
  parentSessionId: string | null
  /** Forked from its parent rather than started by it. */
  fork: boolean
  pullRequests: readonly ClaudeDesktopPullRequest[]
}

const ORCA_OWNED_CWD = /[\\/]\.orca[\\/]bots[\\/]|[\\/]orca[\\/]workspaces[\\/]/

/** Orca started it: an Orca chat, a chat under an Orca account, or a bot or workspace folder. */
export function isOrcaOwnedSession(session: AiVaultSession): boolean {
  return Boolean(
    session.structuredSession ||
    session.accountHome ||
    (session.cwd && ORCA_OWNED_CWD.test(`${session.cwd}/`))
  )
}

export function folderName(path: string): string {
  return (
    path
      .replace(/[\\/]+$/, '')
      .split(/[\\/]/)
      .pop() || path
  )
}

function accountFolder(session: AiVaultSession): string {
  const home = session.accountHome
  if (home && 'path' in home && home.path) {
    return folderName(home.path)
  }
  if (session.agent === 'codex' && session.codexHome) {
    return folderName(session.codexHome)
  }
  return ''
}

function desktopAppKey(entry: ClaudeDesktopSessionEntry): string {
  return `claude-desktop:${entry.profileId}:${entry.accountId}|`
}

function liveDotState(live: ClaudeLiveSessionEntry | undefined): AgentDotState | null {
  if (live?.status === 'waiting') {
    return 'waiting'
  }
  return live?.status === 'busy' ? 'working' : null
}

/** An agent's finished turn in a pane still open: the conversation waits on the person's next message. */
function waitsForReply(state: AgentDotState | null): boolean {
  return state === 'done' || state === 'interrupted'
}

function profileIdsOf(
  session: AiVaultSession,
  entries: readonly ClaudeDesktopSessionEntry[],
  desktop: ClaudeDesktopLookup
): string[] {
  if (entries.length > 0) {
    return entries.map((candidate) => candidate.profileId)
  }
  const own = desktop.accountProfile?.(session) ?? null
  return own ? [own] : []
}

function profileNumber(desktop: ClaudeDesktopLookup, profileId: string | undefined): number | null {
  const index = profileId ? desktop.profiles.findIndex((profile) => profile.id === profileId) : -1
  return index > 0 ? index + 1 : null
}

export function describeSidebarSession(
  session: AiVaultSession,
  orcaState: AgentDotState | null,
  desktop: ClaudeDesktopLookup,
  labels: SidebarSessionsGroupLabels
): SidebarSessionInfo {
  const claude = session.agent === 'claude'
  const entries = claude ? desktop.entries(session.sessionId) : []
  const shown = entries.filter((candidate) => !candidate.archived)
  const entry = shown[0] ?? entries[0]
  const live = claude ? desktop.live(session.sessionId) : undefined
  const orcaOwned = isOrcaOwnedSession(session)
  const state = orcaState ?? liveDotState(live)
  const needsYou =
    (state !== null && agentListStatusNeedsYou(state)) || Boolean(entry?.needsYou && !orcaState)
  const unread = claude && desktop.unseenReply(session.sessionId) && state !== 'working'
  const reply = !needsYou && (waitsForReply(orcaState) || unread)

  let appKey: string
  let appLabel: string
  if (claude && orcaOwned) {
    appKey = `orca|${accountFolder(session)}`
    appLabel = labels.orca
  } else if (claude && entry) {
    appKey = desktopAppKey(entry)
    appLabel = desktop.groupLabel(entry)
  } else if (claude) {
    appKey = 'claude-code|'
    appLabel = labels.claudeCode
  } else {
    const account = accountFolder(session)
    appKey = `agent:${session.agent}|${account}`
    appLabel = account
      ? `${aiVaultAgentLabel(session.agent)} · ${account}`
      : aiVaultAgentLabel(session.agent)
  }
  const parentSessionId = entry?.parentDesktopId
    ? desktop.sessionForDesktopId(entry.parentDesktopId)
    : null
  return {
    // Desktop leaves archived sessions and /btw side chats out of its sidebar.
    hidden: (entries.length > 0 && shown.length === 0 && !orcaOwned) || Boolean(entry?.sideChat),
    attention: needsYou ? 'needs-you' : reply ? 'reply' : null,
    state: state ?? (needsYou ? 'waiting' : null),
    unread,
    appKey,
    appLabel,
    folder: entry
      ? entry.folder
      : session.cwd
        ? session.cwd.replace(/[\\/]+$/, '') || session.cwd
        : null,
    pinned: shown.some((candidate) => candidate.pinned),
    remoteHost: entry?.sshHost ?? null,
    statusLine: entry?.statusLine ?? newestMessage(session),
    inClaudeDesktop: entries.length > 0,
    desktopProfileIds: entries.map((candidate) => candidate.profileId),
    profileIds: profileIdsOf(session, entries, desktop),
    desktopProfileNumber: profileNumber(desktop, entry?.profileId),
    desktopIdByProfile: new Map(
      entries.flatMap((candidate) =>
        candidate.desktopId ? [[candidate.profileId, candidate.desktopId] as const] : []
      )
    ),
    desktopTitle: entry?.title ?? null,
    parentSessionId: parentSessionId === session.sessionId ? null : parentSessionId,
    fork: entry?.fork ?? false,
    pullRequests: entry?.pullRequests ?? []
  }
}

/** The newest line someone wrote in the session, for a session Desktop has no status for. */
function newestMessage(session: AiVaultSession): string | null {
  for (let index = session.previewMessages.length - 1; index >= 0; index -= 1) {
    const message = session.previewMessages[index]
    const text = message?.text.replace(/\s+/g, ' ').trim()
    if (text && (message?.role === 'assistant' || message?.role === 'user')) {
      return text.slice(0, 240)
    }
  }
  return session.lastUserPrompt?.replace(/\s+/g, ' ').trim().slice(0, 240) || null
}
