// claude.ai's session API, called through an Orca browser profile the person signed in to
// themselves: Chromium adds that profile's cookies, so Orca never reads a login token.

import { getMainHttpClient } from '../network/http-client'
import {
  isClaudeRemotePartition,
  type ClaudeRemoteSessionDetails
} from '../../shared/claude-remote/claude-remote-session-types'
import { claudeRemoteSessionDetails } from './claude-remote-details'

const ORIGIN = 'https://claude.ai'
const HEADERS = {
  'anthropic-version': '2023-06-01',
  'anthropic-beta': 'ccr-byoc-2025-07-29'
}
// Marks what Orca posts as a person's: an event naming no client can read as the session's own.
const CLIENT = { 'anthropic-client-platform': 'orca' }
const PAGE = 500
const NEWEST_PAGE = 200
/** Live-view traffic that is no part of the conversation. */
const TRANSPORT_EVENTS = ['stream_event', 'control_request', 'control_response', 'rate_limit_event']

export class ClaudeRemoteApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }

  /** claude.ai refused the browser profile: nobody is signed in there. */
  get needsSignIn(): boolean {
    return this.status === 401 || this.status === 403
  }
}

export type ClaudeRemoteSessionSummary = {
  id: string
  title: string
  details: ClaudeRemoteSessionDetails | null
}

export type ClaudeRemoteEventPage = {
  events: Record<string, unknown>[]
  /** The id to read on from; unchanged when nothing new came. */
  lastId: string | null
  hasMore: boolean
}

export type ClaudeRemoteNewestEvents = {
  /** Newest first. */
  events: { event: Record<string, unknown>; at: string | null }[]
  /** Reads on into older events; null at the session's start. */
  nextCursor: string | null
}

export type ClaudeRemoteApi = {
  listSessions(cursor: string | null): Promise<{
    sessions: ClaudeRemoteSessionSummary[]
    nextCursor: string | null
  }>
  readEvents(sessionId: string, afterId: string | null): Promise<ClaudeRemoteEventPage>
  readNewestEvents(sessionId: string, cursor: string | null): Promise<ClaudeRemoteNewestEvents>
  postEvent(sessionId: string, payload: Record<string, unknown>): Promise<void>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json()
    const error = isRecord(body) && isRecord(body.error) ? body.error : null
    return text(error?.message) ?? `claude.ai answered ${response.status}`
  } catch {
    return `claude.ai answered ${response.status}`
  }
}

export function claudeRemoteApi(partition: string): ClaudeRemoteApi {
  if (!isClaudeRemotePartition(partition)) {
    throw new Error('Only an Orca browser profile can reach claude.ai for a remote session.')
  }
  const client = getMainHttpClient()
  const call = async (path: string, init: RequestInit = {}): Promise<unknown> => {
    if (!client.fetchFromPartition) {
      throw new Error('Remote sessions need the Orca desktop app.')
    }
    const response = await client.fetchFromPartition(partition, `${ORIGIN}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        ...HEADERS,
        ...(init.body ? { ...CLIENT, 'Content-Type': 'application/json' } : {})
      }
    })
    if (!response.ok) {
      throw new ClaudeRemoteApiError(await errorMessage(response), response.status)
    }
    return response.json()
  }
  return {
    async listSessions(cursor) {
      const query = new URLSearchParams(cursor ? { cursor } : {})
      const body = await call(`/v1/code/sessions${cursor ? `?${query}` : ''}`)
      const data = isRecord(body) && Array.isArray(body.data) ? body.data : []
      return {
        sessions: data.flatMap((row) => {
          const id = isRecord(row) ? text(row.id) : null
          return id && isRecord(row)
            ? [{ id, title: text(row.title) ?? '', details: claudeRemoteSessionDetails(row) }]
            : []
        }),
        nextCursor: isRecord(body) ? text(body.next_cursor) : null
      }
    },
    async readEvents(sessionId, afterId) {
      const query = new URLSearchParams({
        limit: String(PAGE),
        ...(afterId ? { after_id: afterId } : {})
      })
      const body = await call(`/v1/sessions/${encodeURIComponent(sessionId)}/events?${query}`)
      const data = isRecord(body) && Array.isArray(body.data) ? body.data : []
      return {
        events: data.filter(isRecord),
        lastId: (isRecord(body) ? text(body.last_id) : null) ?? afterId,
        hasMore: isRecord(body) && body.has_more === true
      }
    },
    async readNewestEvents(sessionId, cursor) {
      const query = new URLSearchParams([
        ['limit', String(NEWEST_PAGE)],
        ['sort_order', 'desc'],
        ...(cursor ? [['cursor', cursor]] : []),
        ...TRANSPORT_EVENTS.map((type) => ['exclude_types', type])
      ])
      const body = await call(`/v1/code/sessions/${encodeURIComponent(sessionId)}/events?${query}`)
      const data = isRecord(body) && Array.isArray(body.data) ? body.data : []
      return {
        events: data.flatMap((entry) =>
          isRecord(entry) && isRecord(entry.payload)
            ? [{ event: entry.payload, at: text(entry.created_at) }]
            : []
        ),
        nextCursor: isRecord(body) ? text(body.next_cursor) : null
      }
    },
    async postEvent(sessionId, payload) {
      await call(`/v1/code/sessions/${encodeURIComponent(sessionId)}/events`, {
        method: 'POST',
        body: JSON.stringify({ session_id: sessionId, events: [{ payload }] })
      })
    }
  }
}
