import { useCallback, useMemo } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useBots } from '@/lib/bot-catalog'
import type { Bot } from '../../../../../shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import type { SidebarSessionLinkActions } from './SidebarSessionLinkMenuItems'

/** A session as a bot's memory/sessions.md lists it. */
export type SessionForBots = {
  agent: string
  sessionId: string
  title: string
  /** A cloud session: claude.ai's id and the Orca browser profile that reaches it. */
  cloud?: { remoteId: string; partition: string }
}

/** The bots on this computer, and the "Give to bot" items for one session. */
export function useSessionBotLinks(
  botSessions: Readonly<Record<string, string[]>>,
  refresh: () => void
): {
  localBots: readonly Bot[]
  /** `resolve` names the session when a bot is picked; null when it can't be given yet. */
  botItems: (
    sessionId: string | null,
    resolve: () => Promise<SessionForBots | null>
  ) => SidebarSessionLinkActions['bots']
} {
  const t = useTranslate()
  const bots = useBots()
  const localBots = useMemo(
    () => bots.filter((bot) => bot.hostId === LOCAL_EXECUTION_HOST_ID),
    [bots]
  )
  const botItems = useCallback(
    (sessionId: string | null, resolve: () => Promise<SessionForBots | null>) =>
      localBots.map((bot) => {
        const attached = sessionId ? (botSessions[bot.id]?.includes(sessionId) ?? false) : false
        const toggle = async (): Promise<void> => {
          const session = await resolve()
          if (session) {
            await window.api.sessionLinks.setBotSession({
              botId: bot.id,
              ...session,
              attached: !attached
            })
            refresh()
          }
        }
        return {
          id: bot.id,
          name: bot.name,
          bot,
          attached,
          toggle: () =>
            void toggle().catch((error: unknown) =>
              toast.error(
                t('sidebar.sessions.botFailed', 'Could not update {{bot}}', { bot: bot.name }),
                { description: error instanceof Error ? error.message : String(error) }
              )
            )
        }
      }),
    [botSessions, localBots, refresh, t]
  )
  return { localBots, botItems }
}
