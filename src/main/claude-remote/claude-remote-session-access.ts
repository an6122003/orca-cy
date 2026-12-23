// Reading and messaging a cloud session without a chat for it here, for `orca cloud-session`. It
// reaches only sessions a person gave to a bot or opened in Orca: those are in the registry.

import { randomUUID } from 'node:crypto'
import type {
  CloudSessionListResult,
  CloudSessionMessage,
  CloudSessionReadResult,
  CloudSessionRow,
  CloudSessionSendResult
} from '../../shared/claude-remote/claude-cloud-session-command'
import type { ClaudeRemoteSessionDetails } from '../../shared/claude-remote/claude-remote-session-types'
import { isClaudeViewerPromptEvent } from '../claude/structured/journal/claude-viewer-prompt'
import { ClaudeRemoteApiError, claudeRemoteApi, type ClaudeRemoteApi } from './claude-remote-api'
import { listClaudeRemoteSessionDetails } from './claude-remote-details'
import {
  claudeRemoteBindings,
  claudeRemoteProviderSessionId,
  type ClaudeRemoteBinding
} from './claude-remote-registry'

// Tool output fills most pages; this many are read back before giving up on more messages.
const MAX_READ_PAGES = 20
const SIGNED_OUT =
  'claude.ai signed this account out in Orca. Open the session in Orca once to sign in.'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function contentText(content: unknown): string {
  if (typeof content === 'string') {
    return content.trim()
  }
  if (!Array.isArray(content)) {
    return ''
  }
  return content
    .flatMap((part) => {
      if (!isRecord(part)) {
        return []
      }
      if (part.type === 'text' && typeof part.text === 'string') {
        return [part.text]
      }
      if (part.type === 'image') {
        return ['[image]']
      }
      return part.type === 'tool_use' && typeof part.name === 'string'
        ? [`[used ${part.name}]`]
        : []
    })
    .join('\n')
    .trim()
}

/** What a remote event says in the conversation; null for tool output, subagents and housekeeping. */
export function cloudSessionMessage(
  event: Record<string, unknown>,
  at: string | null
): CloudSessionMessage | null {
  const message = isRecord(event.message) ? event.message : null
  const role =
    event.type === 'assistant' && typeof event.parent_tool_use_id !== 'string'
      ? 'assistant'
      : isClaudeViewerPromptEvent(event)
        ? 'user'
        : null
  const text = role ? contentText(message?.content) : ''
  return role && text ? { role, text, at } : null
}

function row(
  id: string,
  binding: ClaudeRemoteBinding,
  details: ClaudeRemoteSessionDetails | null
): CloudSessionRow {
  return {
    id,
    title: details?.title ?? binding.title,
    state: details ? (details.needsYou ? 'needs-you' : details.working ? 'working' : 'idle') : null,
    project: details?.repository ?? null,
    connected: details?.connected ?? null
  }
}

async function detailsByRemoteId(
  partition: string
): Promise<ReadonlyMap<string, ClaudeRemoteSessionDetails>> {
  const listed = await listClaudeRemoteSessionDetails(claudeRemoteApi(partition)).catch(() => null)
  return new Map((listed ?? []).flatMap((entry) => (entry.id ? [[entry.id, entry]] : [])))
}

/** Each session once, under the id a bot's list has: a deleted chat's next copy adds a binding. */
async function reachableSessions(): Promise<[string, ClaudeRemoteBinding][]> {
  const byRemoteId = new Map((await claudeRemoteBindings()).map(([, one]) => [one.remoteId, one]))
  return [...byRemoteId].map(([remoteId, one]) => [claudeRemoteProviderSessionId(remoteId), one])
}

export async function listCloudSessions(): Promise<CloudSessionListResult> {
  const bindings = await reachableSessions()
  const partitions = [...new Set(bindings.map(([, binding]) => binding.partition))]
  const details = new Map(
    await Promise.all(
      partitions.map(async (partition) => [partition, await detailsByRemoteId(partition)] as const)
    )
  )
  return {
    sessions: bindings.map(([id, binding]) =>
      row(id, binding, details.get(binding.partition)?.get(binding.remoteId) ?? null)
    )
  }
}

async function boundSession(
  session: string
): Promise<{ id: string; binding: ClaudeRemoteBinding; api: ClaudeRemoteApi }> {
  const wanted = session.trim().toLowerCase()
  const matches = (await reachableSessions()).filter(
    ([id, binding]) => id.startsWith(wanted) || binding.remoteId.toLowerCase() === wanted
  )
  const [match] = matches
  if (!match || matches.length > 1) {
    throw new Error(
      matches.length > 1
        ? `More than one cloud session starts with ${session}. Use its full id.`
        : `No cloud session ${session} here. \`orca cloud-session list\` shows the ones this Orca can reach.`
    )
  }
  return { id: match[0], binding: match[1], api: claudeRemoteApi(match[1].partition) }
}

async function signedIn<T>(work: Promise<T>): Promise<T> {
  try {
    return await work
  } catch (error) {
    throw error instanceof ClaudeRemoteApiError && error.needsSignIn ? new Error(SIGNED_OUT) : error
  }
}

async function currentRow(id: string, binding: ClaudeRemoteBinding): Promise<CloudSessionRow> {
  const details = await detailsByRemoteId(binding.partition)
  return row(id, binding, details.get(binding.remoteId) ?? null)
}

export async function newestCloudSessionMessages(
  api: Pick<ClaudeRemoteApi, 'readNewestEvents'>,
  remoteId: string,
  limit: number
): Promise<CloudSessionMessage[]> {
  const newestFirst: CloudSessionMessage[] = []
  // A message the session's own terminal replays is listed again under the same uuid.
  const seen = new Set<string>()
  let cursor: string | null = null
  for (let page = 0; page < MAX_READ_PAGES && newestFirst.length < limit; page += 1) {
    const read = await api.readNewestEvents(remoteId, cursor)
    for (const { event, at } of read.events) {
      const uuid = typeof event.uuid === 'string' ? event.uuid : null
      const message = uuid && seen.has(uuid) ? null : cloudSessionMessage(event, at)
      if (message) {
        newestFirst.push(message)
        if (uuid) {
          seen.add(uuid)
        }
      }
    }
    cursor = read.nextCursor
    if (!cursor) {
      break
    }
  }
  return newestFirst.slice(0, limit).toReversed()
}

export async function readCloudSession(
  session: string,
  limit: number
): Promise<CloudSessionReadResult> {
  const { id, binding, api } = await boundSession(session)
  const [messages, current] = await Promise.all([
    signedIn(newestCloudSessionMessages(api, binding.remoteId, limit)),
    currentRow(id, binding)
  ])
  return { session: current, messages }
}

/** Posts a message as the account's person, which everyone in the session sees. */
export async function sendToCloudSession(
  session: string,
  text: string
): Promise<CloudSessionSendResult> {
  const { id, binding, api } = await boundSession(session)
  await signedIn(
    api.postEvent(binding.remoteId, {
      type: 'user',
      uuid: randomUUID(),
      session_id: binding.workerSessionId ?? binding.remoteId,
      parent_tool_use_id: null,
      message: { role: 'user', content: [{ type: 'text', text }] }
    })
  )
  return { session: await currentRow(id, binding) }
}
