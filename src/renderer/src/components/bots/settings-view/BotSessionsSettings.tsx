// What a bot knows to work on, from its `memory/sessions.md` (the file its `agent-sessions` skill
// reads): the project folders whose sessions are all its own, and sessions the owner gave it.
import { useMemo } from 'react'
import { FolderGit2, FolderOpen, MessagesSquare, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getIntlLocale } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { useRepos } from '@/store/repos/use-repository-catalog'
import { useAiVaultSessionRefresh } from '../../right-sidebar/ai-vault/scanning/ai-vault-session-refresh'
import { agentLabel } from '../../../../../shared/ai-vault/session-display/ai-vault-session-filters'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { CLAUDE_CLOUD_SESSION_AGENT } from '../../../../../shared/claude-remote/claude-cloud-session-command'
import type { BotHome } from '../../settings/bots/bot-home-files'
import { useBotHomeFile } from '../../settings/bots/use-bot-home-file'
import { countValue } from '../bot-settings-row-states'
import type { BotSettingsPage } from './bot-settings-place'
import { SettingsInsetGroup, SettingsInsetRow } from './BotSettingsRows'
import {
  NEW_BOT_SESSIONS_FILE,
  homeFromBotFolder,
  inBotFolders,
  parseBotSessionsFile,
  tildePath,
  withBotFolderAdded,
  withBotFolderRemoved,
  withBotSessionRemoved,
  type BotSessionsFile
} from '../../../../../shared/bots/bot-sessions-file'

const SESSIONS_FILE = 'memory/sessions.md'
const NO_SCOPE_PATHS: readonly string[] = []
// The sidebar scans as deep, so both share one cached scan.
const SESSION_SCAN_LIMIT = 500
const SHOWN_SESSIONS = 40

function useBotSessionsFile(home: BotHome): {
  parsed: BotSessionsFile | null
  change: (edit: (text: string) => string) => void
} {
  const file = useBotHomeFile(home, SESSIONS_FILE)
  const parsed = useMemo(
    () => (file.disk === null ? null : parseBotSessionsFile(file.disk)),
    [file.disk]
  )
  const change = (edit: (text: string) => string): void => {
    const base = file.disk ?? ''
    void file.write(edit(base || NEW_BOT_SESSIONS_FILE), base)
  }
  return { parsed, change }
}

/** The root's group: Projects and Sessions, each a drill-in. */
export function BotWorkGroup({
  home,
  open
}: {
  home: BotHome
  open: (page: BotSettingsPage) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { parsed } = useBotSessionsFile(home)
  return (
    <SettingsInsetGroup title={t('bots.settingsView.work', 'Projects and sessions')}>
      <SettingsInsetRow
        icon={<FolderGit2 />}
        title={t('bots.settingsView.projects', 'Projects')}
        value={parsed ? countValue(parsed.folders.length) : null}
        page="projects"
        onOpen={() => open('projects')}
      />
      <SettingsInsetRow
        icon={<MessagesSquare />}
        title={t('bots.settingsView.sessions', 'Sessions')}
        value={parsed ? countValue(parsed.attached.length) : null}
        page="sessions"
        onOpen={() => open('sessions')}
      />
    </SettingsInsetGroup>
  )
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button
      variant="muted-field-icon"
      size="icon-sm"
      className="size-6"
      aria-label={label}
      onClick={onClick}
    >
      <X className="size-3.5" />
    </Button>
  )
}

export function BotProjectsPage({ home }: { home: BotHome }): React.JSX.Element {
  const t = useTranslate()
  const { parsed, change } = useBotSessionsFile(home)
  const repos = useRepos()
  const userHome = homeFromBotFolder(home.folderPath)
  const folders = parsed?.folders ?? []
  const addable = repos.filter(
    (repo) => repo.kind !== 'folder' && !inBotFolders(repo.path, folders, userHome)
  )
  const add = (path: string): void =>
    change((text) => withBotFolderAdded(text, tildePath(path, userHome)))
  const remove = t('bots.settingsView.removeProject', 'Remove')
  return (
    <>
      <p className="px-1 text-xs leading-5 text-muted-foreground">
        {t(
          'bots.settingsView.projectsHelp',
          'Every session in these folders is this bot’s to read and build on. * matches anything.'
        )}
      </p>
      <SettingsInsetGroup title={t('bots.settingsView.projects', 'Projects')}>
        {folders.length === 0 ? (
          <SettingsInsetRow title={t('bots.settingsView.noProjects', 'No projects yet')} muted />
        ) : (
          folders.map((folder) => (
            <SettingsInsetRow
              key={folder}
              icon={<FolderOpen />}
              title={folder}
              end={
                <RemoveButton
                  label={remove}
                  onClick={() => change((text) => withBotFolderRemoved(text, folder))}
                />
              }
            />
          ))
        )}
      </SettingsInsetGroup>
      <SettingsInsetGroup
        title={t('bots.settingsView.addProject', 'Add a project')}
        action={
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              void window.api.shell
                .pickDirectory({ defaultPath: userHome ?? undefined })
                .then((path) => path && add(path))
            }
          >
            <Plus />
            {t('bots.settingsView.chooseFolder', 'Choose folder…')}
          </Button>
        }
      >
        {addable.length === 0 ? (
          <SettingsInsetRow
            title={t('bots.settingsView.allProjectsAdded', 'Every Orca project is added')}
            muted
          />
        ) : (
          addable.map((repo) => (
            <SettingsInsetRow
              key={repo.id}
              icon={<FolderGit2 />}
              title={repo.displayName}
              detail={tildePath(repo.path, userHome)}
              end={
                <Button variant="ghost" size="sm" onClick={() => add(repo.path)}>
                  <Plus />
                  {t('bots.settingsView.add', 'Add')}
                </Button>
              }
            />
          ))
        )}
      </SettingsInsetGroup>
    </>
  )
}

function sessionDetail(session: AiVaultSession | undefined, userHome: string | null): string {
  if (!session) {
    return ''
  }
  const when = session.updatedAt
    ? new Date(session.updatedAt).toLocaleDateString(getIntlLocale())
    : ''
  return [agentLabel(session.agent), session.cwd ? tildePath(session.cwd, userHome) : '', when]
    .filter(Boolean)
    .join(' · ')
}

export function BotSessionsPage({ home }: { home: BotHome }): React.JSX.Element {
  const t = useTranslate()
  const { parsed, change } = useBotSessionsFile(home)
  const userHome = homeFromBotFolder(home.folderPath)
  const { sessions } = useAiVaultSessionRefresh(
    NO_SCOPE_PATHS,
    LOCAL_EXECUTION_HOST_ID,
    SESSION_SCAN_LIMIT
  )
  const byId = useMemo(
    () => new Map(sessions.map((session) => [session.sessionId.toLowerCase(), session])),
    [sessions]
  )
  const folders = parsed?.folders ?? []
  const attachedIds = new Set(parsed?.attached.map((entry) => entry.id))
  const inProjects = sessions.filter(
    (session) =>
      !attachedIds.has(session.sessionId.toLowerCase()) &&
      inBotFolders(session.cwd, folders, userHome)
  )
  return (
    <>
      <SettingsInsetGroup
        title={t('bots.settingsView.givenSessions', 'Given to this bot')}
        foot={t(
          'bots.settingsView.giveHelp',
          'Give one from the left sidebar: a session’s … menu › Give to bot.'
        )}
      >
        {(parsed?.attached ?? []).length === 0 ? (
          <SettingsInsetRow title={t('bots.settingsView.noSessions', 'None yet')} muted />
        ) : (
          parsed?.attached.map((entry) => {
            const session = byId.get(entry.id)
            return (
              <SettingsInsetRow
                key={entry.id}
                icon={<MessagesSquare />}
                title={session?.title || entry.title || entry.id}
                detail={
                  entry.agent === CLAUDE_CLOUD_SESSION_AGENT
                    ? t('bots.settingsView.cloudSession', 'Cloud session')
                    : sessionDetail(session, userHome) || entry.agent
                }
                end={
                  <RemoveButton
                    label={t('bots.settingsView.takeBack', 'Take back')}
                    onClick={() => change((text) => withBotSessionRemoved(text, entry.id))}
                  />
                }
              />
            )
          })
        )}
      </SettingsInsetGroup>
      <SettingsInsetGroup
        title={t('bots.settingsView.projectSessions', 'In its projects ({{count}})', {
          count: inProjects.length
        })}
      >
        {inProjects.length === 0 ? (
          <SettingsInsetRow title={t('bots.settingsView.noSessions', 'None yet')} muted />
        ) : (
          inProjects
            .slice(0, SHOWN_SESSIONS)
            .map((session) => (
              <SettingsInsetRow
                key={session.id}
                title={session.title}
                detail={sessionDetail(session, userHome)}
              />
            ))
        )}
      </SettingsInsetGroup>
    </>
  )
}
