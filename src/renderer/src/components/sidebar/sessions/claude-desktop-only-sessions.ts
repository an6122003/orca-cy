import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type {
  ClaudeDesktopIndex,
  ClaudeDesktopSessionEntry
} from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'

const DESKTOP_ONLY_ID_PREFIX = 'claude-desktop-only:'

/** A row that stands for a Claude Desktop session whose transcript is not among the scanned ones. */
export function isClaudeDesktopOnlySession(session: AiVaultSession): boolean {
  return session.id.startsWith(DESKTOP_ONLY_ID_PREFIX)
}

function iso(ms: number | null): string | null {
  return ms === null ? null : new Date(ms).toISOString()
}

/** One row for each session Claude Desktop lists whose transcript Orca did not scan: Claude Code
 *  clears transcripts after 30 days and the scan keeps the newest only, yet Desktop still lists
 *  them. Archived sessions and /btw side chats stay out, as in Desktop's sidebar. */
export function claudeDesktopOnlySessions(
  scanned: readonly AiVaultSession[],
  index: ClaudeDesktopIndex
): AiVaultSession[] {
  const known = new Set(scanned.map((session) => session.sessionId))
  // A record lists the Claude Code ids it went through; a transcript under any of them counts.
  const records = new Map<string, ClaudeDesktopSessionEntry[]>()
  for (const entry of index.sessions) {
    const key = `${entry.profileId}|${entry.desktopId ?? entry.currentCliSessionId}`
    records.set(key, [...(records.get(key) ?? []), entry])
  }
  const rows = new Map<string, AiVaultSession>()
  for (const entries of records.values()) {
    const entry =
      entries.find((candidate) => candidate.cliSessionId === candidate.currentCliSessionId) ??
      entries[0]
    if (
      !entry ||
      entry.archived ||
      entry.sideChat ||
      rows.has(entry.currentCliSessionId) ||
      entries.some((candidate) => known.has(candidate.cliSessionId))
    ) {
      continue
    }
    const updatedAt = iso(entry.lastActivityAt ?? entry.createdAt)
    rows.set(entry.currentCliSessionId, {
      id: `${DESKTOP_ONLY_ID_PREFIX}${entry.currentCliSessionId}`,
      executionHostId: LOCAL_EXECUTION_HOST_ID,
      agent: 'claude',
      sessionId: entry.currentCliSessionId,
      title: entry.title ?? '',
      cwd: entry.cwd,
      branch: null,
      model: null,
      filePath: '',
      codexHome: null,
      createdAt: iso(entry.createdAt),
      updatedAt,
      modifiedAt: updatedAt ?? new Date(0).toISOString(),
      messageCount: 1,
      totalTokens: 0,
      previewMessages: [],
      queuedMessageCount: 0,
      subagentTranscriptCount: 0,
      resumeCommand: '',
      subagent: null
    })
  }
  return [...rows.values()]
}
