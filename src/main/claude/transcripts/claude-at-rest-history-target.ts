// Which Claude transcript an Orca chat continues: the session, the leaf Orca last saw, the profile
// home it runs under and its folder. Shared by at-rest import and the file watch a shown chat uses
// to notice turns another app (Claude Desktop, a terminal) added.

import { splitWorktreeIdForFilesystem } from '../../../shared/worktree/id'
import { isLegacyAgentSessionAccountHome } from '../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'
import { activeProviderContext } from '../../../shared/agent-session/conversation-context/agent-session-provider-context'
import {
  CLAUDE_STRUCTURED_HANDLE_NAMESPACE,
  claudeProviderHandleLeafUuid,
  isAgentSessionProviderHandleInNamespace
} from '../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import type { AgentSessionConversationView } from '../../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import { pendingAgentSessionRewindFork } from '../../../shared/agent-session/lifecycle/rewind/agent-session-rewind'
import { supportsClaudeStructuredLocation } from '../structured/launch/claude-structured-location-support'
import { resolveAdmittedClaudeTranscriptPath } from './claude-at-rest-history-resolve'

export type ClaudeAtRestHistoryTarget = {
  providerSessionId: string
  leafUuid: string
  admittedHome: string
  cwd: string | undefined
}

const isSafeClaudeSessionId = (id: string): boolean =>
  id.length > 0 && id !== '.' && id !== '..' && !/[/\\\0]/.test(id)

/** Null when the chat isn't a local Claude chat Orca can read the transcript of. */
export function claudeAtRestHistoryTarget(
  record: AgentSessionConversationView
): ClaudeAtRestHistoryTarget | null {
  const head = activeProviderContext(record).head?.handle
  const leafUuid = head ? claudeProviderHandleLeafUuid(head) : undefined
  if (
    record.provider !== 'claude' ||
    !supportsClaudeStructuredLocation(record.location) ||
    !isLegacyAgentSessionAccountHome(record.accountHome) ||
    !head ||
    !isAgentSessionProviderHandleInNamespace(head, CLAUDE_STRUCTURED_HANDLE_NAMESPACE) ||
    !isSafeClaudeSessionId(head.nativeId) ||
    !leafUuid ||
    pendingAgentSessionRewindFork(record.rewind, head.nativeId)?.replacesSessionId === head.nativeId
  ) {
    return null
  }
  const launched = record.launchedAccount?.accountHome
  return {
    providerSessionId: head.nativeId,
    leafUuid,
    admittedHome:
      launched && isLegacyAgentSessionAccountHome(launched)
        ? launched.path
        : record.accountHome.path,
    cwd: record.launchDirectory?.trim()
      ? record.launchDirectory
      : splitWorktreeIdForFilesystem(record.location.workspaceId)?.worktreePath
  }
}

/** The transcript file's path, or null when it can't be found. */
export async function claudeAtRestHistoryPath(
  record: AgentSessionConversationView,
  signal: AbortSignal
): Promise<string | null> {
  const target = claudeAtRestHistoryTarget(record)
  if (!target) {
    return null
  }
  const resolved = await resolveAdmittedClaudeTranscriptPath(
    target.admittedHome,
    target.providerSessionId,
    target.cwd,
    signal
  )
  return resolved.kind === 'found' ? resolved.transcriptPath : null
}
