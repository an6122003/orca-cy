// A Claude Desktop session the scan left out (it keeps the newest transcripts only) may still have
// its transcript on this computer; Claude Code deletes old ones after 30 days.

import { resolveSessionFilePath } from '../native-chat/session-file-resolver'
import { readTranscriptHeadCwd } from '../ai-vault/scope/session-scope-cwd'
import type { ClaudeTranscriptLookup } from '../../shared/claude-desktop/claude-desktop-session-types'

/** The session's transcript under the Claude config dir's `projects/*` (CLAUDE_CONFIG_DIR, the
 *  default `~/.claude` and Orca's account homes, as the scan reads them) and the folder it ran in;
 *  null when the file is gone. */
export async function findClaudeTranscript(sessionId: string): Promise<ClaudeTranscriptLookup> {
  const path = await resolveSessionFilePath('claude', sessionId, { hostOnly: true })
  if (!path) {
    return null
  }
  const cwd = await readTranscriptHeadCwd(
    { path, mtimeMs: 0, modifiedAt: '' },
    { cwdOf: (record) => record.cwd }
  )
  return { path, cwd }
}
