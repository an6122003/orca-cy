import type {
  ClaudeDesktopPullRequest,
  ClaudeDesktopSessionEntry
} from '../../shared/claude-desktop/claude-desktop-session-types'

// Desktop marks a session seen a moment after its last write when the person is watching it.
const SEEN_GRACE_MS = 2_000

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function stringField(record: Record<string, unknown>, key: string): string | null {
  const value = record[key]
  return typeof value === 'string' && value.length > 0 ? value : null
}

function timeField(record: Record<string, unknown>, key: string): number | null {
  const value = record[key]
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? null : parsed
  }
  return null
}

/** One Desktop record names its current CLI session and the ones it replaced after a fork or restart. */
const MAX_PULL_REQUESTS = 50
const PR_STATES: Readonly<Record<string, ClaudeDesktopPullRequest['state']>> = {
  OPEN: 'open',
  MERGED: 'merged',
  CLOSED: 'closed'
}

function desktopIdField(record: Record<string, unknown>, key: string): string | null {
  const value = stringField(record, key)
  return value?.startsWith('local_') ? value : null
}

/** A sub-session names the session that started it; a fork, the one it was forked from. */
function parentLink(record: Record<string, unknown>): { parent: string | null; fork: boolean } {
  const spawned = isRecord(record.spawnedFrom) ? record.spawnedFrom : null
  const forkedFrom = desktopIdField(record, 'forkedFromSessionId')
  return {
    parent: (spawned ? desktopIdField(spawned, 'sessionId') : null) ?? forkedFrom,
    fork: forkedFrom !== null || spawned?.userFork === true
  }
}

function pullRequests(record: Record<string, unknown>): ClaudeDesktopPullRequest[] {
  if (!Array.isArray(record.prs)) {
    return []
  }
  const found: ClaudeDesktopPullRequest[] = []
  for (const pr of record.prs.slice(-MAX_PULL_REQUESTS)) {
    if (!isRecord(pr) || typeof pr.prNumber !== 'number' || !Number.isInteger(pr.prNumber)) {
      continue
    }
    const state = typeof pr.state === 'string' ? PR_STATES[pr.state.toUpperCase()] : undefined
    if (!state) {
      continue
    }
    const url = stringField(pr, 'url')
    found.push({ number: pr.prNumber, state, url: url?.startsWith('https://') ? url : null })
  }
  return found
}

const MAX_STATUS_CHARS = 240

/** Desktop's one-line status after the last turn (`postTurnSummary`), else its wrap-up recap. */
function statusLine(record: Record<string, unknown>): string | null {
  const summary = isRecord(record.postTurnSummary)
    ? stringField(record.postTurnSummary, 'status_detail')
    : null
  const wrapUp = isRecord(record.turnWrapUp) ? stringField(record.turnWrapUp, 'description') : null
  const line = (summary ?? wrapUp)?.replace(/\s+/g, ' ').trim()
  return line ? line.slice(0, MAX_STATUS_CHARS) : null
}

// Desktop's own scratch folders (`<data folder>/scratch-workspaces/…`) sit under No folder.
const SCRATCH_FOLDER = /[\\/]scratch-workspaces[\\/]/

function folderField(record: Record<string, unknown>): string | null {
  const folder = stringField(record, 'originCwd') ?? stringField(record, 'cwd')
  return folder && !SCRATCH_FOLDER.test(folder) ? folder.replace(/[\\/]+$/, '') || folder : null
}

function sshHost(record: Record<string, unknown>): string | null {
  return isRecord(record.sshConfig) ? stringField(record.sshConfig, 'sshHost') : null
}

export function claudeDesktopEntriesFromRecord(
  record: unknown,
  profileId: string,
  accountId: string
): ClaudeDesktopSessionEntry[] {
  if (!isRecord(record)) {
    return []
  }
  const current = stringField(record, 'cliSessionId')
  if (!current) {
    return []
  }
  const previous = Array.isArray(record.previousCliSessionIds)
    ? record.previousCliSessionIds.filter((id): id is string => typeof id === 'string')
    : []
  const archived = record.isArchived === true
  const lastActivityAt = timeField(record, 'lastActivityAt')
  const lastFocusedAt = timeField(record, 'lastFocusedAt')
  const link = parentLink(record)
  const base = {
    currentCliSessionId: current,
    desktopId: desktopIdField(record, 'sessionId'),
    parentDesktopId: link.parent,
    fork: link.fork,
    pullRequests: pullRequests(record),
    statusLine: statusLine(record),
    profileId,
    accountId,
    title: stringField(record, 'title'),
    folder: folderField(record),
    cwd: stringField(record, 'cwd'),
    sshHost: sshHost(record),
    pinned: record.isStarred === true,
    sideChat: isRecord(record.spawnedFrom) && record.spawnedFrom.btw === true,
    createdAt: timeField(record, 'createdAt'),
    archived,
    needsYou: !archived && record.interruptedAwaitingPerson === true,
    unseenReply:
      !archived && lastActivityAt !== null && lastActivityAt > (lastFocusedAt ?? 0) + SEEN_GRACE_MS,
    lastActivityAt,
    lastFocusedAt
  }
  return [current, ...previous].map((cliSessionId) => ({ ...base, cliSessionId }))
}
