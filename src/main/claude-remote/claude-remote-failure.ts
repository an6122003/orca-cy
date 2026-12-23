import { randomUUID } from 'node:crypto'
import { ClaudeRemoteApiError } from './claude-remote-api'

/** Why claude.ai could not be reached, in words for the chat. */
export function claudeRemoteFailureText(error: unknown): string {
  if (error instanceof ClaudeRemoteApiError && error.needsSignIn) {
    return 'claude.ai signed this profile out. Sign in again in the Orca browser, then send again.'
  }
  return `Could not reach the session on claude.ai: ${error instanceof Error ? error.message : String(error)}`
}

/** The `result` Claude Code prints for a turn that failed, so the chat ends its turn with `message`. */
export function claudeRemoteErrorResult(
  message: string,
  providerSessionId: string
): Record<string, unknown> {
  return {
    type: 'result',
    subtype: 'error_during_execution',
    is_error: true,
    duration_ms: 0,
    duration_api_ms: 0,
    num_turns: 0,
    result: message,
    errors: [message],
    stop_reason: null,
    total_cost_usd: 0,
    usage: { input_tokens: 0, output_tokens: 0 },
    permission_denials: [],
    session_id: providerSessionId,
    uuid: randomUUID()
  }
}
