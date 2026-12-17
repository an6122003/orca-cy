// A remote session's events, saved as a Claude Code transcript so Orca opens it like any session
// on this computer. claude.ai relays the same messages `claude --output-format stream-json`
// prints; the transcript keeps the conversation's messages and compactions, in order. A subagent's
// messages stay beside the conversation (`isSidechain`), each naming the tool call that started it
// (`parent_tool_use_id`), so the chat shows them inside that call, as Claude does.

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { encodeClaudeProjectPath } from '../ai-vault/scanners/claude/claude-project-dir-encoding'
import { CLAUDE_REMOTE_BRIDGE_VERSION } from '../../shared/claude-remote/claude-remote-session-types'

// Transport fields claude.ai adds; the transcript has its own names for the rest.
const DROPPED = ['created_at', 'historical', 'session_id', 'tool_use_result']

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function transcriptRecord(event: Record<string, unknown>): boolean {
  const type = event.type
  return (
    type === 'user' ||
    type === 'assistant' ||
    (type === 'system' && event.subtype === 'compact_boundary' && !text(event.parent_tool_use_id))
  )
}

/** Transcript lines for the events, oldest first; a message seen twice (a replay) is kept once. */
export function claudeRemoteTranscriptLines(
  events: readonly Record<string, unknown>[],
  identity: { sessionId: string; cwd: string }
): string[] {
  const seen = new Set<string>()
  const lines: string[] = []
  let parentUuid: string | null = null
  /** Each subagent's newest row, by the tool call that started it. */
  const sidechains = new Map<string, string>()
  for (const event of events) {
    const uuid = text(event.uuid)
    if (!uuid || seen.has(uuid) || !transcriptRecord(event)) {
      continue
    }
    seen.add(uuid)
    const record: Record<string, unknown> = { ...event }
    for (const key of DROPPED) {
      delete record[key]
    }
    const caller = text(event.parent_tool_use_id)
    if (!caller) {
      delete record.parent_tool_use_id
    }
    lines.push(
      JSON.stringify({
        parentUuid: caller ? (sidechains.get(caller) ?? null) : parentUuid,
        isSidechain: caller !== null,
        userType: 'external',
        cwd: identity.cwd,
        sessionId: identity.sessionId,
        version: CLAUDE_REMOTE_BRIDGE_VERSION,
        ...record,
        ...(event.tool_use_result === undefined ? {} : { toolUseResult: event.tool_use_result }),
        uuid,
        timestamp: text(event.timestamp) ?? text(event.created_at) ?? new Date(0).toISOString()
      })
    )
    if (caller) {
      sidechains.set(caller, uuid)
    } else {
      parentUuid = uuid
    }
  }
  return lines
}

/** Where Claude Code keeps a folder's session: `<account home>/projects/<folder>/<id>.jsonl`. */
export function claudeRemoteTranscriptPath(
  accountHome: string,
  cwd: string,
  sessionId: string
): string {
  return join(accountHome, 'projects', encodeClaudeProjectPath(cwd), `${sessionId}.jsonl`)
}

/** Writes the transcript when it changed; a rewrite keeps the earlier lines, so Orca imports only
 *  what follows the last message it has. */
export async function writeClaudeRemoteTranscript(
  path: string,
  lines: readonly string[]
): Promise<void> {
  const content = lines.length === 0 ? '' : `${lines.join('\n')}\n`
  const current = await readFile(path, 'utf8').catch(() => null)
  if (current === content) {
    return
  }
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.${process.pid}.tmp`
  await writeFile(temporary, content, 'utf8')
  await rename(temporary, path)
}
