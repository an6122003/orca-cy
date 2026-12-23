// "Open in Claude app" for a workspace or one of its agents: finds the Claude session it ran and
// opens it in the Claude Desktop profile that has it, else the one signed in to its account.

import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { createNonSecureContextUuid } from '../../../../../../shared/identifiers/non-secure-context-uuid'
import type { AiVaultSession } from '../../../../../../shared/ai-vault/contracts/ai-vault-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'
import { aiVaultSessionListArgs } from '../../../right-sidebar/ai-vault/scanning/ai-vault-session-list-request'
import { claudeDesktopLookup } from '../../sessions/claude-desktop-lookup'
import { currentRemoteClaudeChats } from '../../sessions/remote-claude-chats'
import { accountProfileId } from '../../sessions/sidebar-session-account-profile'

const SESSION_LIMIT = 100

export type ClaudeAppTarget = {
  workspaceId: string
  /** The workspace's folder. */
  path: string
  /** One chat of it, by Orca's session id; otherwise its newest Claude session. */
  chatId?: string
}

function updatedMs(session: AiVaultSession): number {
  return Date.parse(session.updatedAt ?? session.modifiedAt) || 0
}

/** The Claude session `target` means: the named chat's, or the workspace's newest. */
export function claudeSessionForTarget(
  sessions: readonly AiVaultSession[],
  target: ClaudeAppTarget
): AiVaultSession | null {
  const mine = sessions.filter((session) => {
    if (session.agent !== 'claude' || session.subagent) {
      return false
    }
    return target.chatId
      ? session.structuredSession?.sessionId === target.chatId
      : session.structuredSession
        ? session.structuredSession.workspaceId === target.workspaceId
        : session.cwd === target.path || session.cwdAliases?.includes(target.path) === true
  })
  return mine.reduce<AiVaultSession | null>(
    (newest, session) =>
      newest === null || updatedMs(session) > updatedMs(newest) ? session : newest,
    null
  )
}

async function findSession(target: ClaudeAppTarget): Promise<AiVaultSession | null> {
  const request = {
    scopePaths: [target.path],
    executionHostScope: LOCAL_EXECUTION_HOST_ID,
    sessionLimit: SESSION_LIMIT
  } as const
  const list = async (force: boolean): Promise<AiVaultSession | null> => {
    const listed = await window.api.aiVault.listSessions(
      aiVaultSessionListArgs(request, { force, requestToken: createNonSecureContextUuid() })
    )
    return claudeSessionForTarget(listed.sessions, target)
  }
  // The saved list can predate a chat that just started.
  return (await list(false)) ?? (await list(true))
}

async function open(target: ClaudeAppTarget): Promise<boolean> {
  const session = await findSession(target)
  if (!session) {
    return false
  }
  const { sessionId } = session
  const cloud = currentRemoteClaudeChats().chats[sessionId]
  if (cloud?.profileId) {
    await window.api.sessionLinks.openInClaudeDesktop({ sessionId, profileId: cloud.profileId })
    return true
  }
  const [index, names] = await Promise.all([
    window.api.sessionLinks.getClaudeDesktopIndex(),
    window.api.sessionLinks.getClaudeDesktopProfileNames()
  ])
  const lookup = claudeDesktopLookup(index, { claudeDesktop: '', otherAccount: '' })
  const [entry] = lookup.entries(sessionId)
  await window.api.sessionLinks.openInClaudeDesktop({
    sessionId,
    profileId:
      entry?.profileId ??
      accountProfileId(session, names.loginByProfileId) ??
      lookup.profiles[0]?.id,
    desktopId: entry?.desktopId ?? undefined
  })
  return true
}

export function openInClaudeApp(target: ClaudeAppTarget): void {
  void open(target).then(
    (opened) => {
      if (!opened) {
        toast.info(
          translate(
            'sidebar.claudeApp.noSession',
            'No Claude session has run in this workspace yet'
          )
        )
      }
    },
    (error: unknown) =>
      toast.error(
        translate('sidebar.claudeApp.openFailed', 'Could not open it in the Claude app'),
        { description: error instanceof Error ? error.message : String(error) }
      )
  )
}
