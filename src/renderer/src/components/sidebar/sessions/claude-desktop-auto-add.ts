import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { ClaudeDesktopSyncMode } from '../../../../../shared/claude-desktop/claude-desktop-sync-settings'
import { isOrcaOwnedSession, type SidebarSessionInfo } from './sidebar-sessions-groups'

const BOT_HOME_CWD = /[\\/]\.orca[\\/]bots[\\/]/

// Desktop refuses a session whose turn is still running elsewhere, so wait for the turn to end.
const TURN_ENDED = new Set<SidebarSessionInfo['state']>([
  null,
  'done',
  'idle',
  'interrupted',
  'unconfirmed'
])

function startedAt(session: AiVaultSession): number {
  const value = session.createdAt ?? session.updatedAt
  const time = value ? Date.parse(value) : Number.NaN
  return Number.isNaN(time) ? 0 : time
}

/** Claude chats Orca started since the setting was turned on, not yet in Claude Desktop. */
export function sessionsToAddToClaudeDesktop(
  sessions: readonly AiVaultSession[],
  describe: (session: AiVaultSession) => SidebarSessionInfo,
  mode: ClaudeDesktopSyncMode,
  since: number | null,
  attempted: ReadonlySet<string>
): AiVaultSession[] {
  if (mode === 'off' || since === null) {
    return []
  }
  return sessions.filter((session) => {
    if (
      session.agent !== 'claude' ||
      session.subagent ||
      session.messageCount === 0 ||
      attempted.has(session.sessionId) ||
      !isOrcaOwnedSession(session) ||
      startedAt(session) < since
    ) {
      return false
    }
    if (mode === 'chats' && session.cwd && BOT_HOME_CWD.test(`${session.cwd}/`)) {
      return false
    }
    const info = describe(session)
    return !info.inClaudeDesktop && TURN_ENDED.has(info.state)
  })
}
