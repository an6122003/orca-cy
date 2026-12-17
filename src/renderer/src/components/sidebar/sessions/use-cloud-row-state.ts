// A cloud row shows its chat's state the way a session row does: highlighted while its chat is
// the one on screen, glowing while it works or waits on the person, a dot for an unread reply,
// and a spinner while it downloads.

import { useCallback, useMemo } from 'react'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { resolveWebSessionVisibleTabId } from '@/runtime/web-session-tabs-sync/navigation/web-session-focus-intent'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { SidebarSessionInfo } from './sidebar-session-info'
import { sessionActivity, type SidebarSessionActivity } from './sidebar-active-sessions'
import {
  remoteClaudeChatForRow,
  remoteClaudeDownloadForRow,
  useRemoteClaudeChats
} from './remote-claude-chats'

export type CloudRowState = {
  /** Its chat is the one on screen. */
  selected: boolean
  /** Messages downloaded so far while it downloads; null otherwise. */
  downloading: number | null
  activity: SidebarSessionActivity
  needsYou: boolean
  unread: boolean
  working: boolean
}

export const IDLE_CLOUD_ROW: CloudRowState = {
  selected: false,
  downloading: null,
  activity: null,
  needsYou: false,
  unread: false,
  working: false
}

function chatKey(workspaceId: string, sessionId: string): string {
  return `${workspaceId}\n${sessionId}`
}

/** Each cloud row's state, by its profile and title. */
export function useCloudRowState(
  sessions: readonly AiVaultSession[],
  describe: (session: AiVaultSession) => SidebarSessionInfo
): {
  rowState: (profileId: string, title: string) => CloudRowState
  /** Chats opened from cloud rows, which show there rather than again among the projects. */
  isCloudChat: (session: AiVaultSession) => boolean
} {
  const remote = useRemoteClaudeChats()
  const visibleChat = useAppStoreFields(
    [
      'activeBrowserTabIdByWorktree',
      'activeFileIdByWorktree',
      'activeGroupIdByWorktree',
      'activeTabIdByWorktree',
      'activeTabType',
      'activeTabTypeByWorktree',
      'activeWorktreeId',
      'groupsByWorktree',
      'unifiedTabsByWorktree'
    ],
    (state) => {
      const worktreeId = state.activeWorktreeId
      const tabId = worktreeId ? resolveWebSessionVisibleTabId(state, worktreeId) : null
      const tab =
        worktreeId && tabId
          ? state.unifiedTabsByWorktree[worktreeId]?.find((candidate) => candidate.id === tabId)
          : null
      return worktreeId && tab?.contentType === 'agent-session'
        ? chatKey(worktreeId, tab.entityId)
        : null
    }
  )
  const chatSessionIds = useMemo(
    () => new Set(Object.values(remote.chats).map((chat) => chat.sessionId)),
    [remote.chats]
  )
  const sessionByChat = useMemo(() => {
    const byChat = new Map<string, AiVaultSession>()
    for (const session of sessions) {
      const structured = session.structuredSession
      if (structured && chatSessionIds.has(structured.sessionId)) {
        byChat.set(chatKey(structured.workspaceId, structured.sessionId), session)
      }
    }
    return byChat
  }, [chatSessionIds, sessions])
  const rowState = useCallback(
    (profileId: string, title: string): CloudRowState => {
      const download = remoteClaudeDownloadForRow(remote, profileId, title)
      const found = remoteClaudeChatForRow(remote, profileId, title)
      if (!found) {
        return { ...IDLE_CLOUD_ROW, downloading: download?.messages ?? null }
      }
      const key = chatKey(found.chat.workspaceId, found.chat.sessionId)
      const session = sessionByChat.get(key)
      const info = session ? describe(session) : null
      return {
        selected: visibleChat === key,
        downloading: download?.messages ?? null,
        activity: info ? sessionActivity(info) : null,
        needsYou: info?.attention === 'needs-you',
        unread: info?.unread === true,
        working: info?.state === 'working'
      }
    },
    [describe, remote, sessionByChat, visibleChat]
  )
  const isCloudChat = useCallback(
    (session: AiVaultSession) =>
      Boolean(session.structuredSession && chatSessionIds.has(session.structuredSession.sessionId)),
    [chatSessionIds]
  )
  return { rowState, isCloudChat }
}
