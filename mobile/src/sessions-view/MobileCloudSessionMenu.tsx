import { useState } from 'react'
import { Bot, ExternalLink, RotateCw } from 'lucide-react-native'
import { mobileBotAvatarSource } from '../bots/host-bot-row-facts'
import { MobileBotAvatar } from '../bots/MobileBotAvatar'
import { ActionSheetModal, type ActionSheetAction } from '../components/sheets/ActionSheetModal'
import { ConfirmModal } from '../components/sheets/ConfirmModal'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import type {
  MobileSessionsViewBot,
  MobileSessionsViewCloudProfile,
  MobileSessionsViewCloudSession
} from './sessions-view-operations'
import type { useMobileSessionsView } from './use-mobile-sessions-view'

type SessionsView = ReturnType<typeof useMobileSessionsView>
type CloudRow = { profileId: string; title: string }

/** Whether a long press has anything to offer: an older computer says neither the page nor the bots. */
export function cloudSessionHasMenu(
  session: MobileSessionsViewCloudSession,
  bots: readonly MobileSessionsViewBot[]
): boolean {
  return Boolean(session.webUrl || session.chat || (session.botIds && bots.length > 0))
}

/** A cloud row's menu, as a right-click on it gives on the computer. The row stays named while the
 *  sheet slides away, so `open` closes it. */
export function MobileCloudSessionMenu({
  view,
  row,
  open,
  onClose
}: {
  view: SessionsView
  row: CloudRow | null
  open: boolean
  onClose: () => void
}) {
  const t = useMobileTranslation()
  const [page, setPage] = useState<'menu' | 'bots'>('menu')
  const [confirming, setConfirming] = useState(false)
  const [giving, setGiving] = useState<string | null>(null)
  // Read from the list each time, so a bot's check follows what the computer says.
  const profile: MobileSessionsViewCloudProfile | undefined = view.profiles?.find(
    (one) => one.id === row?.profileId
  )
  const session = profile?.sessions.find((one) => one.title === row?.title)
  const title = row?.title ?? ''

  const give = async (bot: MobileSessionsViewBot, attached: boolean) => {
    if (!profile || !session) {
      return
    }
    setGiving(bot.id)
    await view.giveCloud(profile, session, bot, attached)
    setGiving(null)
  }

  const menu: ActionSheetAction[] = []
  const webUrl = session?.webUrl
  if (webUrl) {
    menu.push({
      label: t('sessionsView.openInClaude', 'Open in Claude'),
      icon: ExternalLink,
      onPress: () => void view.openInClaude(webUrl)
    })
  }
  if (session?.botIds && view.cloudBots.length > 0) {
    menu.push({
      label: t('sessionsView.giveToBot', 'Give to bot'),
      icon: Bot,
      navigates: true,
      skipAutoClose: true,
      onPress: () => setPage('bots')
    })
  }
  if (session?.chat) {
    menu.push({
      label: t('sessionsView.redownload', 'Download again'),
      icon: RotateCw,
      closeBeforePress: true,
      onPress: () => setConfirming(true)
    })
  }
  const bots = view.cloudBots.map((bot): ActionSheetAction => {
    const attached = session?.botIds?.includes(bot.id) ?? false
    return {
      id: bot.id,
      label: bot.name,
      renderIcon: () => (
        <MobileBotAvatar avatar={mobileBotAvatarSource(bot, view.hostId)} size={22} />
      ),
      checked: attached,
      loading: giving === bot.id,
      disabled: giving !== null,
      skipAutoClose: true,
      onPress: () => void give(bot, !attached)
    }
  })

  return (
    <>
      <ActionSheetModal
        visible={open}
        centeredTitle
        title={page === 'bots' ? t('sessionsView.giveToBot', 'Give to bot') : title}
        subtitle={page === 'bots' ? title : undefined}
        actions={page === 'bots' ? bots : menu}
        onClose={onClose}
        onAfterClose={() => setPage('menu')}
      />
      <ConfirmModal
        visible={confirming}
        title={t('sessionsView.redownloadTitle', 'Download “{{title}}” again?', { title })}
        message={t(
          'sessionsView.redownloadBody',
          'Its chat is replaced by a fresh copy from claude.ai, subagents included. The session on claude.ai does not change.'
        )}
        confirmLabel={t('sessionsView.redownload', 'Download again')}
        onConfirm={() => {
          setConfirming(false)
          if (profile && session) {
            void view.redownloadCloud(profile, session)
          }
        }}
        onCancel={() => setConfirming(false)}
      />
    </>
  )
}
