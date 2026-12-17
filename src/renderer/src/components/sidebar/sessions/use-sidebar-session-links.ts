import { useCallback, useEffect, useMemo, useRef } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useBots } from '@/lib/bot-catalog'
import type { Bot } from '../../../../../shared/bot-types'
import type { AgentDotState } from '@/components/agent/status/AgentStateDot'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { CLAUDE_SESSION_ID_PATTERN } from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import {
  resolveClaudeDesktopSyncMode,
  type ClaudeDesktopSyncSettings
} from '../../../../../shared/claude-desktop/claude-desktop-sync-settings'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import {
  claudeDesktopLookup,
  describeSidebarSession,
  groupSidebarSessions,
  type SidebarSessionsGroup,
  type SidebarSessionInfo
} from './sidebar-sessions-groups'
import { sessionsToAddToClaudeDesktop } from './claude-desktop-auto-add'
import type { SidebarSessionLinkActions } from './SidebarSessionLinkMenuItems'
import { useSessionLinks } from './use-session-links'
import { originalApp } from './sidebar-session-original-app'
import { claudeDesktopOnlySessions } from './claude-desktop-only-sessions'
import { inBotFolders } from '../../../../../shared/bots/bot-sessions-file'
import {
  isBotFolder,
  isHomeFolder,
  isInMissingFolder,
  useMissingSessionFolders
} from './sidebar-session-folders'
import { sessionActivity } from './sidebar-active-sessions'
import { accountProfileId } from './sidebar-session-account-profile'
import { useClaudeDesktopProfileNames } from '../../status-bar/accounts/claude-desktop-profile-names'

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Merges Claude Desktop and the bots into the sidebar's sessions: states, groups, hand-offs, and
 *  adding new Orca chats to Desktop when the setting asks for it. */
export function useSidebarSessionLinks({
  sessions,
  getLiveState,
  settings
}: {
  sessions: readonly AiVaultSession[]
  getLiveState: (session: AiVaultSession) => AgentDotState | null
  settings: ClaudeDesktopSyncSettings | null | undefined
}): {
  groups: SidebarSessionsGroup[]
  describe: (session: AiVaultSession) => SidebarSessionInfo
  linkActions: (session: AiVaultSession) => SidebarSessionLinkActions
  /** Claude Desktop's profiles, Desktop's own first; several mean the list can show one at a time. */
  profiles: readonly { id: string; label: string }[]
  /** The bots whose folders hold `folder`, so its sessions are theirs to work on. */
  botsForFolder: (folder: string | null) => readonly Bot[]
} {
  const t = useTranslate()
  const { desktop, botSessions, botFolders, refresh } = useSessionLinks()
  const bots = useBots()
  const localBots = useMemo(
    () => bots.filter((bot) => bot.hostId === LOCAL_EXECUTION_HOST_ID),
    [bots]
  )
  const labels = useMemo(
    () => ({
      pinned: t('sidebar.sessions.pinned', 'Pinned'),
      noFolder: t('sidebar.sessions.noFolder', 'No folder'),
      orca: t('sidebar.sessions.appOrca', 'Orca'),
      claudeCode: t('sidebar.sessions.appClaudeCode', 'Claude Code'),
      claudeDesktop: t('sidebar.sessions.appClaudeDesktop', 'Claude Desktop'),
      otherAccount: t('sidebar.sessions.otherAccount', 'Other account')
    }),
    [t]
  )
  const names = useClaudeDesktopProfileNames(desktop.profiles.length)
  const lookup = useMemo(
    () => ({
      ...claudeDesktopLookup(desktop, labels),
      accountProfile: (session: AiVaultSession) => accountProfileId(session, names.loginByProfileId)
    }),
    [desktop, labels, names]
  )
  // Every session Desktop lists shows here, also those whose transcript Orca did not scan.
  const allSessions = useMemo(
    () => [...sessions, ...claudeDesktopOnlySessions(sessions, desktop)],
    [desktop, sessions]
  )
  // A session whose folder is gone (a removed worktree, a deleted scratch folder) is left out,
  // unless the person pinned it.
  const missingFolders = useMissingSessionFolders(allSessions)
  const shownSessions = useMemo(
    () =>
      missingFolders.size === 0
        ? allSessions
        : allSessions.filter(
            (session) =>
              !isInMissingFolder(session, missingFolders) ||
              lookup.entries(session.sessionId).some((entry) => entry.pinned)
          ),
    [allSessions, lookup, missingFolders]
  )
  const infos = useMemo(
    () =>
      new Map(
        shownSessions.map((session) => [
          session,
          describeSidebarSession(session, getLiveState(session), lookup, labels)
        ])
      ),
    [getLiveState, labels, lookup, shownSessions]
  )
  const describe = useCallback(
    (session: AiVaultSession): SidebarSessionInfo =>
      infos.get(session) ?? describeSidebarSession(session, getLiveState(session), lookup, labels),
    [getLiveState, infos, labels, lookup]
  )
  // The home folder holds no project, and bots' chats and Look around runs have the Bots section:
  // those stay out unless pinned, working or waiting on the person.
  const groups = useMemo(
    () =>
      groupSidebarSessions(
        shownSessions.filter((session) => {
          const info = describe(session)
          const outOfProjects =
            isHomeFolder(info.folder) || isBotFolder(session.cwd) || isBotFolder(info.folder)
          return !outOfProjects || info.pinned || sessionActivity(info) !== null
        }),
        describe,
        labels
      ),
    [describe, labels, shownSessions]
  )

  const openInDesktop = useCallback(
    (sessionId: string, background: boolean, profileId?: string, desktopId?: string) =>
      window.api.sessionLinks
        .openInClaudeDesktop({ sessionId, background, profileId, desktopId })
        .then(() => window.setTimeout(refresh, 3_000)),
    [refresh]
  )

  const mode = resolveClaudeDesktopSyncMode(settings)
  const since = settings?.claudeDesktopSyncSince ?? null
  const attempted = useRef(new Set<string>())
  useEffect(() => {
    if (!desktop.available) {
      return
    }
    // One at a time: Claude Desktop opens each session it adds. New chats go to the profile signed
    // in to their account, else Desktop's own profile (listed first).
    const [next] = sessionsToAddToClaudeDesktop(sessions, describe, mode, since, attempted.current)
    if (next) {
      attempted.current.add(next.sessionId)
      const profileId = describe(next).profileIds[0] ?? lookup.profiles[0]?.id
      void openInDesktop(next.sessionId, true, profileId).catch((error: unknown) =>
        console.warn('Could not add the session to Claude Desktop', errorText(error))
      )
    }
  }, [describe, desktop.available, lookup, mode, openInDesktop, sessions, since])

  const linkActions = useCallback(
    (session: AiVaultSession): SidebarSessionLinkActions => {
      const id = session.sessionId.toLowerCase()
      const canOpen =
        session.agent === 'claude' && desktop.available && CLAUDE_SESSION_ID_PATTERN.test(id)
      const info = describe(session)
      const inProfiles = info.desktopProfileIds
      const openDesktop = (profileId: string | undefined): void =>
        void openInDesktop(
          session.sessionId,
          false,
          profileId,
          profileId ? info.desktopIdByProfile.get(profileId) : undefined
        ).catch((error: unknown) =>
          toast.error(
            t('sidebar.sessions.claudeDesktopProfileFailed', 'Could not open {{name}}', {
              name: lookup.profileLabel(profileId ?? lookup.profiles[0]?.id ?? '')
            }),
            { description: errorText(error) }
          )
        )
      return {
        original: originalApp(session, {
          canOpenInDesktop: canOpen,
          // The profile that used it last; one that has never listed it gets it added.
          desktopProfileId: info.profileIds[0] ?? lookup.profiles[0]?.id,
          profileLabel: lookup.profileLabel,
          openDesktop,
          openFailed: (name, error) =>
            toast.error(
              t('sidebar.sessions.openInAppFailed', 'Could not open {{name}}', { name }),
              {
                description: errorText(error)
              }
            )
        }),
        claudeDesktop: canOpen
          ? {
              inProfiles: inProfiles.map((profileId) => ({
                id: profileId,
                label: lookup.profileLabel(profileId)
              })),
              profiles: lookup.profiles,
              open: openDesktop
            }
          : null,
        bots: CLAUDE_SESSION_ID_PATTERN.test(id)
          ? localBots.map((bot) => {
              const attached = botSessions[bot.id]?.includes(id) ?? false
              return {
                id: bot.id,
                name: bot.name,
                bot,
                attached,
                toggle: () =>
                  void window.api.sessionLinks
                    .setBotSession({
                      botId: bot.id,
                      agent: session.agent,
                      sessionId: id,
                      title: session.title || session.lastUserPrompt || '',
                      attached: !attached
                    })
                    .then(refresh)
                    .catch((error: unknown) =>
                      toast.error(
                        t('sidebar.sessions.botFailed', 'Could not update {{bot}}', {
                          bot: bot.name
                        }),
                        { description: errorText(error) }
                      )
                    )
              }
            })
          : []
      }
    },
    [botSessions, describe, desktop.available, localBots, lookup, openInDesktop, refresh, t]
  )

  const botsForFolder = useCallback(
    (folder: string | null): readonly Bot[] =>
      folder ? localBots.filter((bot) => inBotFolders(folder, botFolders[bot.id] ?? [], null)) : [],
    [botFolders, localBots]
  )

  return { groups, describe, linkActions, profiles: lookup.profiles, botsForFolder }
}
