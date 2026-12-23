import { useCallback, type Dispatch, type SetStateAction } from 'react'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { openExternalLink } from '../platform/external-links/external-link'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { withCloudSessionGiven } from './cloud-session-given'
import {
  sessionsViewGiveCloudWrite,
  sessionsViewOpenCloudWrite,
  sessionsViewRedownloadCloudWrite,
  type MobileSessionsViewBot,
  type MobileSessionsViewChat,
  type MobileSessionsViewCloudProfile,
  type MobileSessionsViewCloudSession
} from './sessions-view-operations'
import { sessionsViewFailureText } from './sessions-view-failure-text'

// The computer downloads the whole session from claude.ai before it answers.
const OPEN_CLOUD_OPTIONS = { failWhenDisconnected: true, timeoutMs: 5 * 60_000 }
const GIVE_CLOUD_OPTIONS = { failWhenDisconnected: true, timeoutMs: 60_000 }

type Row = [profile: MobileSessionsViewCloudProfile, session: MobileSessionsViewCloudSession]

/** What a cloud row does, as its menu on the computer: opens as a chat here or in Claude, goes to a
 *  bot, or downloads afresh. */
export function useMobileCloudSessionActions({
  client,
  openChat,
  refresh,
  run,
  showToast,
  setProfiles,
  readCloud
}: {
  client: RpcClient | null
  openChat: (chat: MobileSessionsViewChat, agent: string) => Promise<void>
  refresh: () => Promise<void>
  run: (id: string, work: () => Promise<void>) => Promise<void>
  showToast: (text: string) => void
  setProfiles: Dispatch<SetStateAction<MobileSessionsViewCloudProfile[] | undefined>>
  readCloud: () => Promise<void>
}) {
  const t = useMobileTranslation()

  const openCloud = useCallback(
    (...[profile, session]: Row) =>
      run(`${profile.id}\n${session.title}`, async () => {
        if (session.chat) {
          await openChat(session.chat, 'claude')
          return
        }
        if (!client) {
          return
        }
        const { chat } = sessionsViewOpenCloudWrite.interpret(
          await sessionsViewOpenCloudWrite.request(
            client,
            { profileId: profile.id, title: session.title },
            OPEN_CLOUD_OPTIONS
          )
        )
        await openChat(chat, 'claude')
        void refresh()
      }),
    [client, openChat, refresh, run]
  )

  // The sidebar menu's "Download again": the computer drops its chat and downloads it afresh.
  const redownloadCloud = useCallback(
    (...[profile, session]: Row) =>
      run(`${profile.id}\n${session.title}`, async () => {
        if (!client) {
          return
        }
        const { chat } = sessionsViewRedownloadCloudWrite.interpret(
          await sessionsViewRedownloadCloudWrite.request(
            client,
            { profileId: profile.id, title: session.title },
            OPEN_CLOUD_OPTIONS
          )
        )
        await openChat(chat, 'claude')
        void refresh()
      }),
    [client, openChat, refresh, run]
  )

  const openInClaude = useCallback(
    async (url: string) => {
      if (!(await openExternalLink(url))) {
        showToast(t('sessionsView.openInClaudeFailed', "Couldn't open Claude."))
      }
    },
    [showToast, t]
  )

  const giveCloud = useCallback(
    async (...[profile, session, bot, attached]: [...Row, MobileSessionsViewBot, boolean]) => {
      if (!client) {
        return
      }
      const row = { profileId: profile.id, title: session.title, botId: bot.id }
      try {
        sessionsViewGiveCloudWrite.interpret(
          await sessionsViewGiveCloudWrite.request(client, { ...row, attached }, GIVE_CLOUD_OPTIONS)
        )
        // Listing asks claude.ai and takes seconds, so the check shows now; the read drops any older one.
        setProfiles((profiles) => profiles && withCloudSessionGiven(profiles, row, attached))
        void readCloud()
      } catch (failure) {
        showToast(
          sessionsViewFailureText(
            failure,
            t('sessionsView.giveFailed', "Couldn't update {{bot}}.", { bot: bot.name })
          )
        )
      }
    },
    [client, readCloud, setProfiles, showToast, t]
  )

  return { openCloud, redownloadCloud, openInClaude, giveCloud }
}
