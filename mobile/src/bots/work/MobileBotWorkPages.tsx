// Settings › Projects and Settings › Sessions: the desktop's BotProjectsPage and BotSessionsPage.
// A swipe removes a folder or takes a session back; the phone has no folder picker, so only Orca's
// projects can be added here.
import type { ReactNode } from 'react'
import {
  FolderGit2,
  FolderMinus,
  FolderOpen,
  MessagesSquare,
  Plus,
  Undo2
} from 'lucide-react-native'
import {
  tildePath,
  withBotFolderAdded,
  withBotFolderRemoved,
  withBotSessionRemoved
} from '../../../../src/shared/bots/bot-sessions-file'
import { CLAUDE_CLOUD_SESSION_AGENT } from '../../../../src/shared/claude-remote/claude-cloud-session-command'
import { MOBILE_AI_VAULT_CAPABILITY } from '../../agent-history/agent-history-capability'
import { LIST_LEADING_INSET, ListRow } from '../../components/list/ListGroup'
import { SwipeRowActions } from '../../components/list/SwipeRowActions'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { intlLocaleFor } from '../../i18n/ui-intl-locale'
import { useMobileTranslation, useMobileUiLocale } from '../../i18n/use-mobile-translation'
import {
  SettingsEmptyRow,
  SettingsNote,
  SettingsSection
} from '../../settings/settings-screen-frame'
import type { MobilePalette } from '../../theme/mobile-theme'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { useRouteCapability } from '../../worktree/execution-hosts/use-route-capability'
import { HomeFileBody } from '../soul-memory/MobileBotSoulAndMemory'
import {
  addableBotProjects,
  botProjectSessions,
  botSessionDetail,
  botSessionsById,
  givenSessionRow
} from './bot-work-lists'
import {
  BOT_SESSIONS_FILE,
  useBotHostProjects,
  useBotWorkSessions,
  type BotSessionsFileState
} from './use-bot-work-reads'

// The desktop lists as many of the sessions in its projects.
const SHOWN_SESSIONS = 40

export type BotWorkPageProps = {
  client: RpcClient | null
  file: BotSessionsFileState
  /** The owner's home folder on the host, for `~/` paths; null until the bot's folder is known. */
  home: string | null
  /** Changes can be written: the host is online and takes a phone's writes. */
  editable: boolean
  /** Online, but too old to take a phone's writes. */
  needsNewerHost: boolean
  hostName: string
  reads: number
  banner: ReactNode
  onBack: () => void
}

const icon = (Icon: typeof FolderOpen, colors: MobilePalette) => (
  <Icon size={18} color={colors.textPrimary} strokeWidth={2} />
)

/** The header, the offline banner, the too-old note, then the file's body once read. */
function WorkPage(props: BotWorkPageProps & { title: string; children: () => ReactNode }) {
  const t = useMobileTranslation()
  return (
    <>
      <SheetHeader
        title={props.title}
        onBack={{ label: t('bots.lookAround.back', 'Back to Settings'), onPress: props.onBack }}
      />
      {props.banner}
      {props.needsNewerHost ? (
        <SettingsNote>
          {t(
            'bots.settingsView.phoneEditsNeedNewerOrca',
            'To change these from this phone, update Orca on {{host}}.',
            { host: props.hostName }
          )}
        </SettingsNote>
      ) : null}
      <HomeFileBody
        read={props.file.read}
        name={BOT_SESSIONS_FILE}
        title={BOT_SESSIONS_FILE}
        hostName={props.hostName}
        onRetry={props.file.refresh}
      >
        {props.children}
      </HomeFileBody>
    </>
  )
}

export function MobileBotProjectsPage(props: BotWorkPageProps) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const projects = useBotHostProjects(props.client)
  const { file, home } = props
  const canEdit = props.editable && !file.busy
  const folders = file.parsed?.folders ?? []
  const addable = projects && addableBotProjects(projects, folders, home)
  const remove = t('bots.settingsView.removeProject', 'Remove')
  return (
    <WorkPage {...props} title={t('bots.settingsView.projects', 'Projects')}>
      {() => (
        <>
          <SettingsNote>
            {t(
              'bots.settingsView.projectsHelp',
              'Every session in these folders is this bot’s to read and build on. * matches anything.'
            )}
          </SettingsNote>
          <SettingsSection
            title={t('bots.settingsView.projects', 'Projects')}
            separatorInset={LIST_LEADING_INSET}
          >
            {folders.length === 0 ? (
              <SettingsEmptyRow>
                {t('bots.settingsView.noProjects', 'No projects yet')}
              </SettingsEmptyRow>
            ) : (
              folders.map((folder) => (
                <SwipeRowActions
                  key={folder}
                  enabled={canEdit}
                  trailing={{
                    label: remove,
                    accessibilityLabel: t('bots.settingsView.removeNamed', 'Remove {{name}}', {
                      name: folder
                    }),
                    icon: FolderMinus,
                    background: colors.statusRed,
                    foreground: colors.onStatusRed,
                    onPress: () => file.change((text) => withBotFolderRemoved(text, folder))
                  }}
                >
                  {() => (
                    <ListRow
                      leading={icon(FolderOpen, colors)}
                      title={folder}
                      titleEllipsis="middle"
                    />
                  )}
                </SwipeRowActions>
              ))
            )}
          </SettingsSection>
          <SettingsSection
            title={t('bots.settingsView.addProject', 'Add a project')}
            separatorInset={LIST_LEADING_INSET}
            footer={t(
              'bots.settingsView.otherFolders',
              'Another folder can be added from this bot’s Settings on {{host}}.',
              { host: props.hostName }
            )}
          >
            {addable === null ? (
              <SettingsEmptyRow>
                {t('bots.settingsView.readingProjects', 'Reading projects…')}
              </SettingsEmptyRow>
            ) : addable.length === 0 ? (
              <SettingsEmptyRow>
                {t('bots.settingsView.allProjectsAdded', 'Every Orca project is added')}
              </SettingsEmptyRow>
            ) : (
              addable.map((project) => (
                <ListRow
                  key={project.id}
                  leading={icon(FolderGit2, colors)}
                  title={project.name}
                  subtitle={tildePath(project.path, home)}
                  subtitleLines={1}
                  accessory={icon(Plus, colors)}
                  accessibilityRole="button"
                  accessibilityLabel={t('bots.settingsView.addNamed', 'Add {{name}}', {
                    name: project.name
                  })}
                  disabled={!canEdit}
                  onPress={() =>
                    file.change((text) => withBotFolderAdded(text, tildePath(project.path, home)))
                  }
                />
              ))
            )}
          </SettingsSection>
        </>
      )}
    </WorkPage>
  )
}

export function MobileBotSessionsPage(props: BotWorkPageProps) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const intlLocale = intlLocaleFor(useMobileUiLocale())
  const listsSessions = useRouteCapability(MOBILE_AI_VAULT_CAPABILITY)
  const scan = useBotWorkSessions(props.client, listsSessions, props.reads)
  const { file, home } = props
  const canEdit = props.editable && !file.busy
  const formatDate = (iso: string) => new Date(iso).toLocaleDateString(intlLocale)
  const sessions = scan.status === 'ready' ? scan.sessions : []
  const scanned = botSessionsById(sessions)
  const attached = file.parsed?.attached ?? []
  const inProjects = file.parsed ? botProjectSessions(sessions, file.parsed, home) : []
  const none = <SettingsEmptyRow>{t('bots.settingsView.noSessions', 'None yet')}</SettingsEmptyRow>
  return (
    <WorkPage {...props} title={t('bots.settingsView.sessions', 'Sessions')}>
      {() => (
        <>
          <SettingsSection
            title={t('bots.settingsView.givenSessions', 'Given to this bot')}
            separatorInset={LIST_LEADING_INSET}
            footer={t(
              'bots.settingsView.giveHelp',
              'Give one on {{host}}: in the sidebar, a session’s … menu › Give to bot.',
              { host: props.hostName }
            )}
          >
            {attached.length === 0
              ? none
              : attached.map((entry) => {
                  const row = givenSessionRow(entry, scanned, home, formatDate)
                  return (
                    <SwipeRowActions
                      key={entry.id}
                      enabled={canEdit}
                      trailing={{
                        label: t('bots.settingsView.takeBack', 'Take back'),
                        accessibilityLabel: t(
                          'bots.settingsView.takeBackNamed',
                          'Take back {{name}}',
                          { name: row.title }
                        ),
                        icon: Undo2,
                        background: colors.statusRed,
                        foreground: colors.onStatusRed,
                        onPress: () => file.change((text) => withBotSessionRemoved(text, entry.id))
                      }}
                    >
                      {() => (
                        <ListRow
                          leading={icon(MessagesSquare, colors)}
                          title={row.title}
                          subtitle={
                            entry.agent === CLAUDE_CLOUD_SESSION_AGENT
                              ? t('bots.settingsView.cloudSession', 'Cloud session')
                              : row.detail || undefined
                          }
                          subtitleLines={1}
                        />
                      )}
                    </SwipeRowActions>
                  )
                })}
          </SettingsSection>
          <SettingsSection
            title={t('bots.settingsView.projectSessions', 'In its projects ({{total}})', {
              total: inProjects.length
            })}
          >
            {scan.status === 'unsupported' ? (
              <SettingsEmptyRow>
                {t(
                  'bots.settingsView.sessionsNeedNewerOrca',
                  'Listing them needs a newer Orca on {{host}}.',
                  { host: props.hostName }
                )}
              </SettingsEmptyRow>
            ) : scan.status === 'failed' ? (
              <SettingsEmptyRow>
                {t(
                  'bots.settingsView.sessionsReadFailed',
                  'Couldn’t list the sessions on {{host}}.',
                  {
                    host: props.hostName
                  }
                )}
              </SettingsEmptyRow>
            ) : scan.status === 'loading' ? (
              <SettingsEmptyRow>
                {t('bots.settingsView.readingSessions', 'Reading sessions…')}
              </SettingsEmptyRow>
            ) : inProjects.length === 0 ? (
              none
            ) : (
              inProjects
                .slice(0, SHOWN_SESSIONS)
                .map((session) => (
                  <ListRow
                    key={session.id}
                    title={session.title}
                    subtitle={botSessionDetail(session, home, formatDate) || undefined}
                    subtitleLines={1}
                  />
                ))
            )}
          </SettingsSection>
        </>
      )}
    </WorkPage>
  )
}
