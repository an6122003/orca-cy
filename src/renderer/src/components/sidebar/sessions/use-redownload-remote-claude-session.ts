// "Download again" on a cloud row: its chat here is deleted and the session downloaded afresh, with
// everything a newer Orca reads from it (subagents among them). The session on claude.ai is untouched.

import { useCallback } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { ipcOrRuntimeTargetForHostId } from '@/runtime/rpc/targets/runtime-client-target'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import {
  orcaChatDeleteRefusalText,
  type OrcaChatDeleteResult
} from '../../../../../shared/agent-session/chat-deletion/orca-chat-delete'
import type { ClaudeArtifactAccount } from '../../native-chat/tools/artifacts/claude-artifact-browser'
import { openRemoteClaudeSession } from './open-remote-claude-session'
import {
  currentRemoteClaudeChats,
  forgetRemoteClaudeChat,
  remoteClaudeChatForRow
} from './remote-claude-chats'

export type RemoteClaudeRow = {
  profileId: string
  title: string
  activeWorktreeId: string | null
  account: ClaudeArtifactAccount
}

/** Deletes the chat on this computer; null once it is gone, else why it could not be. */
async function deleteChat(sessionId: string): Promise<string | null> {
  const target = ipcOrRuntimeTargetForHostId(LOCAL_EXECUTION_HOST_ID)
  if (!target) {
    return translate('chats.delete.failed', "Couldn't delete the chat")
  }
  try {
    const result = await callStructuredAgentSession<OrcaChatDeleteResult>(
      target,
      'agentSession.delete',
      { sessionId },
      {}
    )
    if (result.outcome === 'deleted' || result.reason === 'not-found') {
      return null
    }
    return orcaChatDeleteRefusalText(translate, result.reason)
  } catch {
    return translate('chats.delete.failed', "Couldn't delete the chat")
  }
}

/** Drops a cloud row's chat on this computer, so the next open downloads it afresh; null once
 *  it is gone (or it had none), else why it could not be. A phone's "Download again" uses it too. */
export async function dropRemoteClaudeRowChat(
  profileId: string,
  title: string
): Promise<string | null> {
  const found = remoteClaudeChatForRow(currentRemoteClaudeChats(), profileId, title)
  if (!found) {
    return null
  }
  const failure = await deleteChat(found.chat.sessionId)
  if (failure === null) {
    forgetRemoteClaudeChat(found.providerSessionId)
  }
  return failure
}

export function useRedownloadRemoteClaudeSession(): (row: RemoteClaudeRow) => Promise<void> {
  const confirm = useConfirmationDialog()
  return useCallback(
    async (row) => {
      if (remoteClaudeChatForRow(currentRemoteClaudeChats(), row.profileId, row.title)) {
        const confirmed = await confirm({
          title: translate('sidebar.sessions.cloudRedownloadTitle', 'Download “{{title}}” again?', {
            title: row.title
          }),
          description: translate(
            'sidebar.sessions.cloudRedownloadBody',
            'Its chat here is replaced by a fresh copy from claude.ai, subagents included. The session on claude.ai does not change.'
          ),
          confirmLabel: translate('sidebar.sessions.cloudRedownload', 'Download again')
        })
        if (!confirmed) {
          return
        }
        const failure = await dropRemoteClaudeRowChat(row.profileId, row.title)
        if (failure !== null) {
          toast.error(failure)
          return
        }
      }
      await openRemoteClaudeSession(row)
    },
    [confirm]
  )
}
