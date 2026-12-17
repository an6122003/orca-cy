// Claude Code cloud sessions live on claude.ai or on another computer. The sidebar lists them with
// Claude Code's own `--teleport` picker, run as the Claude Desktop profile's account, and opens
// one as a chat relayed through claude.ai; the terminal picker is the fallback.

import { quoteStartupArg } from '../../../../../shared/agent-launch/startup/tui-agent-startup-shell'
import type { ClaudeDesktopProfileLogin } from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import { CLAUDE_CLOUD_SYSTEM_PROFILE } from '../../../../../shared/claude-remote/claude-remote-session-types'

export const CLAUDE_CLOUD_SESSIONS_URL = 'https://claude.ai/code'

/** `claude --teleport` as the profile's account: the `claude` shell function runs a foreign
 *  CLAUDE_CONFIG_DIR as that launch's folder, and a pointer naming no account as System default. */
export function claudeTeleportCommand(login: ClaudeDesktopProfileLogin): string {
  const account =
    login.kind === 'config-dir'
      ? `CLAUDE_CONFIG_DIR=${quoteStartupArg(login.configDir, 'posix')}`
      : 'ORCA_CLAUDE_PROFILE_POINTER=/dev/null'
  return `${account} claude --teleport`
}

/** The profiles whose cloud sessions can be pulled: the chosen one, or every one under All. */
export function cloudSessionProfiles(
  profiles: readonly { id: string; label: string }[],
  chosen: string,
  logins: Readonly<Record<string, ClaudeDesktopProfileLogin>>
): { id: string; label: string; login: ClaudeDesktopProfileLogin }[] {
  const shown = profiles.flatMap((profile) => {
    const login = logins[profile.id]
    return login && (chosen === profile.id || !profiles.some((p) => p.id === chosen))
      ? [{ ...profile, login }]
      : []
  })
  // Without Claude Desktop here, Claude Code's own account on this computer lists them.
  return profiles.length > 0
    ? shown
    : [{ id: CLAUDE_CLOUD_SYSTEM_PROFILE, label: '', login: { kind: 'system-default' } }]
}

function normalTitle(title: string): string {
  return title.replace(/\s+/g, ' ').trim().toLowerCase()
}

/** Whether a local session's title is the one the cloud picker shows, which it may cut with "…". */
export function cloudTitleMatches(local: string | null | undefined, cloud: string): boolean {
  if (!local) {
    return false
  }
  const mine = normalTitle(local)
  const theirs = normalTitle(cloud)
  if (theirs.endsWith('…')) {
    const head = theirs.slice(0, -1).trim()
    return head.length > 0 && mine.startsWith(head)
  }
  return mine === theirs
}

/** The Orca account a profile's login uses: its managed account id, or null for the System default. */
export function orcaClaudeAccountIdForLogin(
  login: { kind: 'system-default' } | { kind: 'config-dir'; configDir: string }
): string | null {
  return login.kind === 'config-dir'
    ? (/[\\/]claude-profiles[\\/]([^\\/]+)[\\/]home[\\/]?$/.exec(login.configDir)?.[1] ?? null)
    : null
}
