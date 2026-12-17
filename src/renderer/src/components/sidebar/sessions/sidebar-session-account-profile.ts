// A Claude session Claude Desktop does not list yet (an Orca chat whose first turn still runs)
// belongs to the Desktop profile signed in to the account it runs on, so a profile's list shows
// it at once and Desktop gets it in that profile.

import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { ClaudeDesktopProfileLogin } from '../../../../../shared/claude-desktop/claude-desktop-session-types'

function trimmed(path: string): string {
  return path.replace(/[\\/]+$/, '')
}

/** The Desktop profile whose login is the account `session` runs on; null when none is. */
export function accountProfileId(
  session: AiVaultSession,
  logins: Readonly<Record<string, ClaudeDesktopProfileLogin>>
): string | null {
  if (session.agent !== 'claude') {
    return null
  }
  const home = session.accountHome
  // No account folder means Claude Code's own login on this computer (System default).
  const folder = home && 'path' in home && home.path ? trimmed(home.path) : null
  for (const [profileId, login] of Object.entries(logins)) {
    const matches =
      folder === null
        ? login.kind === 'system-default'
        : login.kind === 'config-dir' && trimmed(login.configDir) === folder
    if (matches) {
      return profileId
    }
  }
  return null
}
