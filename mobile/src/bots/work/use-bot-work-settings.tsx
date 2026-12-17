// Settings' Projects and sessions, as the desktop's BotWorkGroup: what the bot knows to work on, from
// its memory/sessions.md. Projects counts its folders and Sessions the ones it was given.
import type { ReactNode } from 'react'
import { homeFromBotFolder } from '../../../../src/shared/bots/bot-sessions-file'
import { MOBILE_FILE_WRITE_RUNTIME_CAPABILITY } from '../../../../src/shared/file-write/file-write-disk-precondition'
import { ListRow } from '../../components/list/ListGroup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { useRouteCapability } from '../../worktree/execution-hosts/use-route-capability'
import type { SheetBot } from '../bot-sheet-operations'
import type { SettingsFeature, SettingsRootPage } from '../MobileBotSettingsRoot'
import { MobileBotProjectsPage, MobileBotSessionsPage } from './MobileBotWorkPages'
import { useBotSessionsFile } from './use-bot-work-reads'

export function useBotWorkSettings(
  settings: {
    client: RpcClient | null
    routeBot: { bot: SheetBot; reads: number }
    showToast: (message: string, durationMs?: number) => void
    online: boolean
    hostName: string
    home: { folderPath: string | null }
  },
  banner: ReactNode,
  page: SettingsRootPage | null,
  setPage: (page: SettingsRootPage | null) => void
): SettingsFeature {
  const t = useMobileTranslation()
  const { client, online, hostName } = settings
  const { bot, reads } = settings.routeBot
  const takesWrites = useRouteCapability(MOBILE_FILE_WRITE_RUNTIME_CAPABILITY)
  const file = useBotSessionsFile({
    client,
    folderWorkspaceId: bot.folderWorkspaceId,
    reads,
    hostName,
    showToast: settings.showToast
  })
  const count = (value: number | undefined) =>
    value === undefined ? undefined : value > 0 ? String(value) : t('bots.settings.none', 'None')
  const pageProps = {
    client,
    file,
    home: settings.home.folderPath ? homeFromBotFolder(settings.home.folderPath) : null,
    editable: online && takesWrites,
    needsNewerHost: online && !takesWrites,
    hostName,
    reads,
    banner,
    onBack: () => setPage(null)
  }
  return {
    rows: [
      {
        key: 'projects',
        group: 'work',
        node: (
          <ListRow
            title={t('bots.settingsView.projects', 'Projects')}
            value={count(file.parsed?.folders.length)}
            navigates
            onPress={() => setPage('projects')}
          />
        )
      },
      {
        key: 'sessions',
        group: 'work',
        node: (
          <ListRow
            title={t('bots.settingsView.sessions', 'Sessions')}
            value={count(file.parsed?.attached.length)}
            navigates
            onPress={() => setPage('sessions')}
          />
        )
      }
    ],
    page:
      page === 'projects' ? (
        <MobileBotProjectsPage {...pageProps} />
      ) : page === 'sessions' ? (
        <MobileBotSessionsPage {...pageProps} />
      ) : null
  }
}
