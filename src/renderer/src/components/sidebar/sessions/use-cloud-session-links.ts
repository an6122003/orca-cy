import { useCallback } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { CLAUDE_CLOUD_SESSION_AGENT } from '../../../../../shared/claude-remote/claude-cloud-session-command'
import type { ClaudeRemoteSessionDetails } from '../../../../../shared/claude-remote/claude-remote-session-types'
import { existingClaudeArtifactBrowserProfile } from '../../native-chat/tools/artifacts/claude-artifact-browser'
import type { SidebarSessionLinkActions } from './SidebarSessionLinkMenuItems'
import type { SessionForBots, useSessionBotLinks } from './use-session-bot-links'

export type CloudSessionLinkActions = (row: {
  /** The Claude Desktop profile whose account owns the session. */
  profileId: string
  /** The Orca browser profile's key for that account. */
  accountKey: string
  title: string
  /** What claude.ai says about it; null until Orca is signed in there as the account. */
  details: ClaudeRemoteSessionDetails | null
}) => SidebarSessionLinkActions

/** A cloud row's hand-offs, as session rows have them: the Claude app, and the bots. */
export function useCloudSessionLinks({
  desktopAvailable,
  profileLabel,
  botItems
}: {
  desktopAvailable: boolean
  profileLabel: (profileId: string) => string
  botItems: ReturnType<typeof useSessionBotLinks>['botItems']
}): CloudSessionLinkActions {
  const t = useTranslate()
  return useCallback(
    ({ profileId, accountKey, title, details }) => {
      // Claude Code's own list names a row by title only; its id comes from claude.ai.
      const explainNoId = (): void =>
        void toast.info(
          t(
            'sidebar.sessions.cloudOpenOnce',
            'Click “{{title}}” to open it in Orca once first, so Orca can find it on claude.ai.',
            { title }
          )
        )
      const remoteId = details?.id ?? null
      const profile = { id: profileId, label: profileLabel(profileId) }
      const open = (): void => {
        if (!remoteId) {
          explainNoId()
          return
        }
        void window.api.sessionLinks
          .openInClaudeDesktop({ sessionId: remoteId, profileId })
          .catch((error: unknown) =>
            toast.error(
              t('sidebar.sessions.claudeDesktopProfileFailed', 'Could not open {{name}}', {
                name: profile.label
              }),
              { description: error instanceof Error ? error.message : String(error) }
            )
          )
      }
      const forBots = async (): Promise<SessionForBots | null> => {
        const browser = await existingClaudeArtifactBrowserProfile(accountKey)
        if (!remoteId || !details?.orcaId || !browser) {
          explainNoId()
          return null
        }
        return {
          agent: CLAUDE_CLOUD_SESSION_AGENT,
          sessionId: details.orcaId,
          title: details.title,
          cloud: { remoteId, partition: browser.partition }
        }
      }
      return {
        original: null,
        claudeDesktop: desktopAvailable
          ? { inProfiles: [profile], profiles: [profile], open }
          : null,
        bots: botItems(details?.orcaId ?? null, forBots)
      }
    },
    [botItems, desktopAvailable, profileLabel, t]
  )
}
