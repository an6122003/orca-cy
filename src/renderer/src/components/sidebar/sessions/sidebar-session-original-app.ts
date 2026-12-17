import {
  aiVaultAgentLabel,
  type AiVaultSession
} from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { SidebarSessionOriginal } from './SidebarSessionLinkMenuItems'

export type OriginalAppSources = {
  canOpenInDesktop: boolean
  desktopProfileId: string | undefined
  profileLabel: (profileId: string) => string
  openDesktop: (profileId: string | undefined) => void
  openFailed: (appName: string, error: unknown) => void
}

/** Where "Open in …" takes a session: Claude Code sessions to the Claude Desktop profile that used
 *  them last (added to Desktop's own profile if none lists them), Codex threads to the Codex app,
 *  Antigravity sessions to their folder in Antigravity. Other agents have no app to go back to. */
export function originalApp(
  session: AiVaultSession,
  sources: OriginalAppSources
): SidebarSessionOriginal | null {
  if (session.agent === 'claude') {
    const profileId = sources.desktopProfileId
    return sources.canOpenInDesktop && profileId
      ? {
          appName: sources.profileLabel(profileId),
          kind: 'claude-desktop',
          open: () => sources.openDesktop(profileId)
        }
      : null
  }
  if (session.agent !== 'codex' && session.agent !== 'antigravity') {
    return null
  }
  const app = session.agent
  const appName = aiVaultAgentLabel(app)
  return {
    appName,
    kind: 'app',
    open: () =>
      void window.api.sessionLinks
        .openInApp({ app, sessionId: session.sessionId, cwd: session.cwd })
        .catch((error: unknown) => sources.openFailed(appName, error))
  }
}
