// What claude.ai's session list says about each cloud session, for its sidebar row: the model and
// effort it runs, how full its context is, and the repository and branch it works in.

import type { ClaudeRemoteSessionDetails } from '../../shared/claude-remote/claude-remote-session-types'
import { ClaudeRemoteApiError, type ClaudeRemoteApi } from './claude-remote-api'
import { claudeRemoteProviderSessionId } from './claude-remote-registry'

// A worker in any other state is running a turn.
const IDLE_WORKER = new Set(['idle', 'stopped', 'exited', 'offline', 'terminated'])

/** The sidebar shows the newest sessions; older pages are not read for their details. */
const MAX_DETAIL_PAGES = 3
/** A chat's own session is looked for this far back. */
const MAX_SETTINGS_PAGES = 10

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

/** `owner/repo` from a source's GitHub URL or bare `owner/repo`. */
function repositoryName(url: string): string | null {
  const match = /(?:github\.com[/:])?([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(url)
  return match?.[1] ?? null
}

function firstRepository(config: Record<string, unknown> | null): string | null {
  const sources = Array.isArray(config?.sources) ? config.sources : []
  for (const source of sources) {
    const url = isRecord(source) && source.type === 'git_repository' ? text(source.url) : null
    const name = url ? repositoryName(url) : null
    if (name) {
      return name
    }
  }
  return null
}

/** One row of `GET /v1/code/sessions`; null without a title to match its sidebar row by. */
export function claudeRemoteSessionDetails(row: unknown): ClaudeRemoteSessionDetails | null {
  if (!isRecord(row)) {
    return null
  }
  const title = text(row.title)
  if (!title) {
    return null
  }
  const config = isRecord(row.config) ? row.config : null
  const meta = isRecord(row.external_metadata) ? row.external_metadata : null
  const usage = isRecord(meta?.context_usage) ? meta.context_usage : null
  const used = count(usage?.used_tokens)
  const max = count(usage?.max_tokens)
  const repository = firstRepository(config)
  const branches = isRecord(meta?.current_branches) ? meta.current_branches : {}
  const branch =
    (repository ? text(branches[repository]) : null) ??
    Object.values(branches)
      .map(text)
      .find((name) => name !== null) ??
    null
  const client = isRecord(row.client_metadata) ? row.client_metadata : null
  const worker = text(row.worker_status)
  const bucket = text(row.status_bucket)
  const id = text(row.id)
  const needsYou = bucket === 'blocked' || worker === 'requires_action'
  return {
    title,
    id,
    orcaId: id ? claudeRemoteProviderSessionId(id) : null,
    parentId: text(client?.displayParentSessionId),
    working: !needsYou && worker !== null && !IDLE_WORKER.has(worker),
    needsYou,
    unread: row.unread === true,
    fork: /^fork\b/i.test(title),
    model: text(meta?.model) ?? text(config?.model),
    effort: text(meta?.effort_level) ?? text(config?.effort_level),
    context: used !== null && max !== null && max > 0 ? { used, max } : null,
    repository,
    branch,
    connected: row.connection_status === 'connected',
    claudeCodeVersion: text(meta?.container_cc_version)
  }
}

/** The newest sessions' details; null when the browser profile is not signed in to claude.ai. */
export async function listClaudeRemoteSessionDetails(
  api: ClaudeRemoteApi
): Promise<ClaudeRemoteSessionDetails[] | null> {
  const details: ClaudeRemoteSessionDetails[] = []
  let cursor: string | null = null
  try {
    for (let page = 0; page < MAX_DETAIL_PAGES; page += 1) {
      const listed = await api.listSessions(cursor)
      details.push(...listed.sessions.flatMap((session) => session.details ?? []))
      cursor = listed.nextCursor
      if (!cursor) {
        break
      }
    }
  } catch (error) {
    if (error instanceof ClaudeRemoteApiError && error.needsSignIn) {
      return null
    }
    throw error
  }
  return details
}

export type ClaudeRemoteSessionSettings = { model: string | null; effort: string | null }

/** A `get_settings` answer as Claude Code gives it, naming what the session runs. */
export function claudeRemoteSettingsReply(
  settings: ClaudeRemoteSessionSettings | null
): Record<string, unknown> {
  return {
    applied: {
      ...(settings?.model ? { model: settings.model } : {}),
      ...(settings?.effort ? { effort: settings.effort } : {})
    },
    effective: {}
  }
}

/** The model and effort claude.ai reports for one session; null when it is not listed. */
export async function readClaudeRemoteSessionSettings(
  api: ClaudeRemoteApi,
  remoteId: string
): Promise<ClaudeRemoteSessionSettings | null> {
  let cursor: string | null = null
  for (let page = 0; page < MAX_SETTINGS_PAGES; page += 1) {
    const listed = await api.listSessions(cursor)
    const found = listed.sessions.find((session) => session.id === remoteId)
    if (found) {
      return found.details ? { model: found.details.model, effort: found.details.effort } : null
    }
    cursor = listed.nextCursor
    if (!cursor) {
      return null
    }
  }
  return null
}
