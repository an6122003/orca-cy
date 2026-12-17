// Opening a cloud row: find the session on claude.ai, save its history as a transcript in the
// account's Claude folder for the chat's workspace, and mark the chat as relayed.

import { homedir } from 'node:os'
import {
  CLAUDE_CLOUD_SYSTEM_PROFILE,
  claudeRemoteWorkerSessionId,
  type ClaudeRemoteSessionOpen,
  type ClaudeRemoteSessionOpenArgs,
  type ClaudeRemoteSessionProgress
} from '../../shared/claude-remote/claude-remote-session-types'
import type { ClaudeDesktopProfileLogin } from '../../shared/claude-desktop/claude-desktop-session-types'
import { getAppEnvironment, hasAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { readClaudeDesktopProfileNames } from '../claude-desktop/claude-desktop-profile-names'
import { defaultClaudeConfigDir } from '../claude/structured/launch/claude-config-dir-pin'
import { resolveLoginShellEnvironment } from '../startup/shell-environment/login-shell-environment'
import { ClaudeRemoteApiError, claudeRemoteApi, type ClaudeRemoteApi } from './claude-remote-api'
import {
  claudeRemoteBinding,
  claudeRemoteProviderSessionId,
  saveClaudeRemoteBinding
} from './claude-remote-registry'
import { claudeRemoteRelayIsLive } from './claude-remote-relay-server'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import {
  claudeRemoteTranscriptLines,
  claudeRemoteTranscriptPath,
  writeClaudeRemoteTranscript
} from './claude-remote-transcript'

const MAX_LIST_PAGES = 10
const MAX_EVENT_PAGES = 200
const MAX_COPIES = 1000

function normalTitle(title: string): string {
  return title.replace(/\s+/g, ' ').trim().toLowerCase()
}

/** Whether claude.ai's title is the one the picker showed, which may cut it with "…". */
export function claudeRemoteTitleMatches(remote: string, shown: string): boolean {
  const theirs = normalTitle(remote)
  const mine = normalTitle(shown)
  if (mine.endsWith('…')) {
    const head = mine.slice(0, -1).trim()
    return head.length > 0 && theirs.startsWith(head)
  }
  return theirs === mine
}

async function findSession(api: ClaudeRemoteApi, title: string): Promise<string | null> {
  let cursor: string | null = null
  for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
    const listed = await api.listSessions(cursor)
    const match = listed.sessions.find((session) => claudeRemoteTitleMatches(session.title, title))
    if (match) {
      return match.id
    }
    cursor = listed.nextCursor
    if (!cursor) {
      return null
    }
  }
  return null
}

function isMessage(event: Record<string, unknown>): boolean {
  return event.type === 'user' || event.type === 'assistant'
}

async function readHistory(
  api: ClaudeRemoteApi,
  remoteId: string,
  onMessages: (messages: number) => void
): Promise<{ events: Record<string, unknown>[]; lastId: string | null }> {
  const events: Record<string, unknown>[] = []
  let lastId: string | null = null
  let messages = 0
  for (let page = 0; page < MAX_EVENT_PAGES; page += 1) {
    const read = await api.readEvents(remoteId, lastId)
    events.push(...read.events)
    messages += read.events.filter(isMessage).length
    onMessages(messages)
    lastId = read.lastId
    if (!read.hasMore || read.events.length === 0) {
      break
    }
  }
  return { events, lastId }
}

function workerSessionId(events: readonly Record<string, unknown>[]): string | null {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    const id = event ? claudeRemoteWorkerSessionId(event) : null
    if (id) {
      return id
    }
  }
  return null
}

/** The session's Claude id: the first copy whose chat was not deleted, since a deleted chat's
 *  conversation is never adopted again ("Download again" deletes it for a fresh one). */
function usableProviderSessionId(remoteId: string): string {
  const deleted = getStructuredAgentSessionHost()?.deps.store.deletedChats
  for (let copy = 0; copy < MAX_COPIES; copy += 1) {
    const providerSessionId = claudeRemoteProviderSessionId(remoteId, copy)
    if (!deleted?.hasConversation({ provider: 'claude', providerSessionId })) {
      return providerSessionId
    }
  }
  return claudeRemoteProviderSessionId(remoteId, MAX_COPIES)
}

async function accountHome(profileId: string, dataRoot: string): Promise<string | null> {
  const login: ClaudeDesktopProfileLogin | undefined =
    (await readClaudeDesktopProfileNames(dataRoot)).loginByProfileId[profileId] ??
    (profileId === CLAUDE_CLOUD_SYSTEM_PROFILE ? { kind: 'system-default' } : undefined)
  if (!login) {
    return null
  }
  return login.kind === 'config-dir'
    ? login.configDir
    : defaultClaudeConfigDir(await resolveLoginShellEnvironment())
}

export async function prepareClaudeRemoteSession(
  args: ClaudeRemoteSessionOpenArgs,
  onProgress: (progress: Omit<ClaudeRemoteSessionProgress, 'requestId'>) => void = () => {}
): Promise<ClaudeRemoteSessionOpen> {
  if (!hasAppEnvironment()) {
    return { status: 'error', message: 'Orca is still starting.' }
  }
  const home = await accountHome(args.profileId, getAppEnvironment().getPath('userData'))
  if (!home) {
    return { status: 'error', message: 'This profile’s account is not signed in to Claude Code.' }
  }
  const cwd = args.cwd ?? homedir()
  try {
    const api = claudeRemoteApi(args.partition)
    onProgress({ phase: 'finding', messages: 0 })
    const remoteId = await findSession(api, args.title)
    if (!remoteId) {
      return { status: 'not-found' }
    }
    const providerSessionId = usableProviderSessionId(remoteId)
    // A chat already linked has the history; rewriting its transcript would restart it.
    if (!claudeRemoteRelayIsLive(providerSessionId)) {
      const history = await readHistory(api, remoteId, (messages) =>
        onProgress({ phase: 'downloading', messages })
      )
      onProgress({
        phase: 'saving',
        messages: history.events.filter(isMessage).length
      })
      const lines = claudeRemoteTranscriptLines(history.events, {
        sessionId: providerSessionId,
        cwd
      })
      await writeClaudeRemoteTranscript(
        claudeRemoteTranscriptPath(home, cwd, providerSessionId),
        lines
      )
      const previous = await claudeRemoteBinding(providerSessionId)
      await saveClaudeRemoteBinding(providerSessionId, {
        remoteId,
        partition: args.partition,
        title: args.title,
        lastEventId: history.lastId,
        workerSessionId: workerSessionId(history.events) ?? previous?.workerSessionId ?? null
      })
    }
    return { status: 'ok', providerSessionId, cwd }
  } catch (error) {
    if (error instanceof ClaudeRemoteApiError && error.needsSignIn) {
      return { status: 'signin', cwd }
    }
    return { status: 'error', message: error instanceof Error ? error.message : String(error) }
  }
}
