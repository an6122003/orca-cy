// A cloud session has several people in it: a prompt typed in the Claude app, on claude.ai, in the
// session's own terminal or in another Orca reaches this chat only as a remote event. No submission
// here owns its bubble, so the relay marks the frame and the journal writes the prompt itself.

import { agentJournalItemKey } from '../../../../shared/agent-session/journal/agent-session-journal-item-key'
import type { AgentJournalMessageItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import type { NativeChatBlock } from '../../../../shared/native-chat/native-chat-types'
import { isClaudeToolResultContent } from '../../../../shared/agent-hook-listener/providers/claude/transcripts/claude-tool-content'
import { decodeClaudeTranscriptLine } from '../../../native-chat/transcript-decoding/transcript-line-decoders-claude'
import type { ClaudeMessageJournalContext } from './claude-message-journaling'
import {
  claudeHasReplayContent,
  claudeMessageIdentity,
  claudeRecord,
  readClaudeMessageEnvelope,
  type ClaudeMessageEnvelope
} from './claude-structured-item-translation'

/** Set by the relay only: Claude Code never sends it. */
export const CLAUDE_VIEWER_PROMPT_KEY = 'orca_viewer_prompt'

const IMAGE_ONLY = '[image]'

/** Marks a remote `user` frame a person typed; false for any other. */
export function markClaudeViewerPrompt(frame: Record<string, unknown>): boolean {
  if (!isClaudeViewerPromptEvent(frame)) {
    return false
  }
  frame[CLAUDE_VIEWER_PROMPT_KEY] = true
  return true
}

/** Whether a remote `user` event is something a person typed, not tool output, a subagent's task or
 *  text Claude Code injected. */
export function isClaudeViewerPromptEvent(event: Record<string, unknown>): boolean {
  if (event.type !== 'user' || typeof event.parent_tool_use_id === 'string') {
    return false
  }
  // Clients may post without a session id, which an envelope needs.
  const envelope = readClaudeMessageEnvelope({ ...event, session_id: 'remote' })
  return (
    envelope?.role === 'user' &&
    claudeHasReplayContent(envelope) &&
    !envelope.content.some((part) => isClaudeToolResultContent(claudeRecord(part)))
  )
}

/** The bubble a marked prompt shows, read as history import reads the same prompt; null for a
 *  frame that is not one, and for text that is not a prompt (a stop marker, a command's output). */
function claudeViewerPromptBody(
  frame: Record<string, unknown>,
  envelope: ClaudeMessageEnvelope
): AgentJournalMessageItem | null {
  if (frame[CLAUDE_VIEWER_PROMPT_KEY] !== true) {
    return null
  }
  const decoded = decodeClaudeTranscriptLine(JSON.stringify(frame), envelope.uuid)
  if (decoded && decoded.role !== 'user') {
    return null
  }
  const blocks: NativeChatBlock[] = decoded ? [...decoded.blocks] : []
  // An uploaded image arrives as bytes with no file here; a prompt of nothing else still shows.
  if (
    blocks.length === 0 &&
    envelope.content.some((part) => claudeRecord(part)?.type === 'image')
  ) {
    blocks.push({ type: 'text', text: IMAGE_ONLY })
  }
  return blocks.length > 0 ? { kind: 'message', role: 'user', blocks } : null
}

/** Writes a marked prompt as the person's bubble. It starts a turn when nothing is running; one sent
 *  mid-turn joins that turn. */
export function journalClaudeViewerPrompt(
  ctx: Pick<ClaudeMessageJournalContext, 'sink' | 'turn' | 'corrections'>,
  frame: Record<string, unknown>,
  envelope: ClaudeMessageEnvelope,
  observedAt: number
): boolean {
  const body = claudeViewerPromptBody(frame, envelope)
  if (!body) {
    return false
  }
  const identity = claudeMessageIdentity(envelope)
  const options = ctx.corrections.stampFor(null)(identity, body)
  ctx.sink.appendItem(identity, body, { ...options, lifecycle: true })
  if (!ctx.turn.isOpen) {
    ctx.turn.allowReopen()
    ctx.turn.open(
      {
        sessionId: envelope.sessionId,
        turnId: envelope.uuid,
        startedAt: observedAt,
        userItemId: agentJournalItemKey(identity)
      },
      observedAt
    )
  }
  return true
}
