import React, { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useShallow } from '@/store/shallow'
import { useAppStore } from '@/store/index'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import {
  selectFolderWorkspaces,
  selectWorktreesByRepo
} from '@/store/workspaces/catalog/workspace-record-fields'
import { useAllWorktrees } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import { useRepos } from '@/store/repos/use-repository-catalog'
import { useTranslate } from '@/i18n/use-translate'
import { Folder } from 'lucide-react'
import { RepoMark } from '@/components/repo/RepoMark'
import { AgentSessionContinuationDialog } from '@/components/agent-session-continuation/AgentSessionContinuationDialog'
import { useAiVaultSessionLaunchActions } from '../../right-sidebar/ai-vault/session-actions/ai-vault-session-launch-actions'
import { useAiVaultOriginalPaneActions } from '../../right-sidebar/ai-vault/session-actions/ai-vault-original-pane-actions'
import { useAiVaultSessionRowHandlers } from '../../right-sidebar/ai-vault/session-actions/use-ai-vault-session-row-handlers'
import { useAiVaultSessionDeleteAction } from '../../right-sidebar/ai-vault/session-actions/ai-vault-session-delete-action'
import { useAiVaultResumeCatalogs } from '../../right-sidebar/ai-vault/session-actions/use-ai-vault-resume-catalogs'
import { useAiVaultPanelSessionResume } from '../../right-sidebar/ai-vault/session-actions/use-ai-vault-panel-session-resume'
import { useAiVaultSessionRefresh } from '../../right-sidebar/ai-vault/scanning/ai-vault-session-refresh'
import { useAiVaultPanelHostScope } from '../../right-sidebar/ai-vault/scope/ai-vault-host-scope'
import { useAiVaultPanelWorkspace } from '../../right-sidebar/ai-vault/scope/use-ai-vault-panel-workspace'
import { useSidebarSessionLinks } from './use-sidebar-session-links'
import { SidebarSessionGroup } from './SidebarSessionGroup'
import {
  claudeDesktopOnlyRowActions,
  resolveSidebarSessionRowActions,
  type SidebarSessionActionSources
} from './sidebar-session-row-actions'
import { isClaudeDesktopOnlySession } from './claude-desktop-only-sessions'
import { mergeProjectSessionGroups } from './sidebar-project-sessions'
import { ALL_PROFILES, filterSessionGroups } from './sidebar-profile-filter'
import { SidebarProfileSwitch } from './SidebarProfileSwitch'
import { SidebarCloudSessions } from './SidebarCloudSessions'
import { useCloudRowState } from './use-cloud-row-state'
import { usePublishSessionsView } from './use-publish-sessions-view'
import { sessionsViewGroupLook } from './sessions-view-group-look'
import type { SidebarSessionsGroup } from './sidebar-sessions-groups'
import { resolveRepoMarkAppearances } from '../../../../../shared/repository/appearance/repo-mark-appearance'
import { cloudTitleMatches } from './sidebar-cloud-sessions'
import type { SidebarSessionRowActions } from './SidebarSessionRow'
import { isHomeFolder } from './sidebar-session-folders'
import { activeSessionsFirst, sessionActivity } from './sidebar-active-sessions'
import { openHeaderCreateComposer } from '../worktree-list/rows/header-create-workspace-target'

// Enough for every folder Claude Desktop and Codex list; older sessions come from Desktop's index.
const SIDEBAR_SESSION_LIMIT = 500

function toggled(key: string): (current: ReadonlySet<string>) => ReadonlySet<string> {
  return (current) => {
    const next = new Set(current)
    if (next.has(key)) {
      next.delete(key)
    } else {
      next.add(key)
    }
    return next
  }
}
const NO_SCOPE_PATHS: readonly string[] = []
const PROFILE_FILTER_KEY = 'orca.sidebarSessions.claudeProfile'

/** Every agent session on this computer, grouped for the left sidebar; rows and actions are the
 *  Agent Session History panel's own. */
export default function SidebarSessionsList({
  showRows
}: {
  /** Folded, the list keeps scanning so new Orca chats can still reach Claude Desktop. */
  showRows: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const { workspaceId: activeWorktreeId, worktree: activeWorktree } =
    useAiVaultPanelWorkspace(undefined)
  const repos = useRepos()
  const allWorktrees = useAllWorktrees()
  // Resume targets resolve against every project and worktree, as Session History's panel does.
  const resumeTargetState = useAppStoreFields(
    ['projects', 'settings', 'folderWorkspaces', 'projectGroups', 'repos', 'worktreesByRepo'],
    useShallow((state) => ({
      projects: state.projects,
      settings: state.settings,
      folderWorkspaces: selectFolderWorkspaces(state),
      projectGroups: state.projectGroups,
      repos: state.repos,
      worktreesByRepo: selectWorktreesByRepo(state)
    }))
  )
  const agentCmdOverrides = resumeTargetState.settings?.agentCmdOverrides
  const paneActions = useAiVaultOriginalPaneActions()
  const { executionHostScope } = useAiVaultPanelHostScope(activeWorktreeId, resumeTargetState)
  useAiVaultResumeCatalogs(executionHostScope)
  const { error, loading, scopePending, refresh, sessions } = useAiVaultSessionRefresh(
    NO_SCOPE_PATHS,
    executionHostScope,
    SIDEBAR_SESSION_LIMIT,
    false
  )
  const { getSessionWorktreeInfo, getSessionResumeState, getSessionResumeInChat } =
    useAiVaultPanelSessionResume({
      sessions,
      repos,
      allWorktrees,
      workspaceId: activeWorktreeId,
      resumeTargetState,
      getSessionPaneOwnerWorkspaceId: paneActions.getSessionPaneOwnerWorkspaceId
    })
  const launchActions = useAiVaultSessionLaunchActions({
    activeWorktree: activeWorktree ?? null,
    activeWorktreeId,
    targetState: resumeTargetState,
    agentCmdOverrides
  })
  const archiveInDesktop = useCallback(
    (session: AiVaultSession): void => {
      void window.api.sessionLinks
        .archiveInClaudeDesktop({ sessionId: session.sessionId })
        .then((count) => {
          if (count > 0) {
            toast.success(t('sidebar.sessions.archivedInDesktop', 'Archived in Claude Desktop'))
          }
        })
        .catch((error: unknown) =>
          toast.error(t('sidebar.sessions.archiveFailed', 'Could not archive in Claude Desktop'), {
            description: error instanceof Error ? error.message : String(error)
          })
        )
    },
    [t]
  )
  // A folder that is no Orca project yet becomes one, then opens the new-workspace composer.
  const createInFolder = useCallback((folder: string | null): void => {
    if (!folder) {
      return
    }
    void useAppStore
      .getState()
      .addRepoPath(folder, 'git', { runtimeEnvironmentId: null })
      .then((added) => added && openHeaderCreateComposer(added, { pinHost: true }))
  }, [])
  // A deleted Claude Code session is archived in Claude Desktop too, so neither lists it.
  const requestDelete = useAiVaultSessionDeleteAction({
    refresh,
    onDeleted: (session) => {
      if (session.agent === 'claude' && !session.structuredSession) {
        archiveInDesktop(session)
      }
    }
  })
  const rowHandlers = useAiVaultSessionRowHandlers({
    jumpToOriginalPane: paneActions.jumpToOriginalPane,
    copyResumeCommand: launchActions.copyResumeCommand,
    requestDelete
  })

  const { groups, describe, linkActions, cloudLinkActions, profiles, botsForFolder } =
    useSidebarSessionLinks({
      sessions,
      getLiveState: paneActions.getSessionLiveState,
      settings: resumeTargetState.settings
    })
  const { rowState: cloudRowState, isCloudChat } = useCloudRowState(sessions, describe)
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(() => new Set())
  const toggleGroup = useCallback((key: string) => setCollapsedGroups(toggled(key)), [])
  // Sub-sessions show under their parent until the person folds them, as in Claude Desktop.
  const [foldedParents, setFoldedParents] = useState<ReadonlySet<string>>(() => new Set())
  const toggleParent = useCallback((rowId: string) => setFoldedParents(toggled(rowId)), [])
  // Long folders show their newest rows first, as Desktop does, until the person asks for more.
  const [expandedGroups, setExpandedGroups] = useState<ReadonlySet<string>>(() => new Set())
  const expandGroup = useCallback((key: string) => setExpandedGroups(toggled(key)), [])
  // Row handlers are rebuilt each render, so rows read actions on render rather than memoize them.
  const sources: SidebarSessionActionSources = {
    getOriginalPaneTarget: paneActions.getOriginalPaneTarget,
    isStructuredSessionOpen: paneActions.isStructuredSessionOpen,
    getWorktreeInfo: getSessionWorktreeInfo,
    getSessionResumeState,
    getSessionResumeInChat,
    onJumpToWorktree: paneActions.jumpToWorktree,
    onResume: launchActions.handleResume,
    onContinueInNewSession: launchActions.handleContinueInNewSession,
    onResumeInNewChat: launchActions.handleResumeInNewChat,
    onResumeInNewCli: launchActions.handleResumeInNewCli,
    onArchiveInDesktop: archiveInDesktop,
    ...rowHandlers
  }

  // Projects and sessions are one list: a project's folders and workspaces group under its name.
  const projectFolders = useMemo(
    () =>
      repos.map((repo) => ({
        repoId: repo.id,
        label: repo.displayName,
        paths: [
          repo.path,
          ...allWorktrees.filter((tree) => tree.repoId === repo.id).map((tree) => tree.path)
        ],
        nested: repo.kind !== 'folder' && !isHomeFolder(repo.path)
      })),
    [repos, allWorktrees]
  )
  // Working and waiting sessions, and their folders, come first, under Pinned.
  const [profileFilter, setProfileFilter] = useState(
    () => localStorage.getItem(PROFILE_FILTER_KEY) ?? ALL_PROFILES
  )
  const chooseProfile = useCallback((value: string) => {
    localStorage.setItem(PROFILE_FILTER_KEY, value)
    setProfileFilter(value)
  }, [])
  // A profile that is gone (Desktop's folder removed) falls back to every session.
  const profile = profiles.some((entry) => entry.id === profileFilter) ? profileFilter : null
  // A chat opened from a cloud row shows its state on that row, not again here.
  const everyProfile = useMemo(
    () =>
      filterSessionGroups(
        activeSessionsFirst(
          mergeProjectSessionGroups(groups, projectFolders),
          (session) => sessionActivity(describe(session)) !== null
        ),
        (session) => !isCloudChat(session)
      ),
    [describe, groups, isCloudChat, projectFolders]
  )
  const merged = useMemo(
    () =>
      profile
        ? filterSessionGroups(everyProfile, (session) =>
            describe(session).profileIds.includes(profile)
          )
        : everyProfile,
    [describe, everyProfile, profile]
  )

  const markAppearances = useMemo(() => resolveRepoMarkAppearances(repos), [repos])
  const groupLook = useCallback(
    (group: SidebarSessionsGroup) =>
      sessionsViewGroupLook(group, repos, markAppearances, botsForFolder),
    [botsForFolder, markAppearances, repos]
  )
  // A phone chooses its own profile, so it gets every profile's sessions.
  usePublishSessionsView({
    groupLook,
    groups: everyProfile,
    describe,
    resumeInChat: getSessionResumeInChat,
    profiles,
    rowState: cloudRowState,
    activeWorktreeId: activeWorktreeId ?? null
  })

  const actionsFor = (session: AiVaultSession): SidebarSessionRowActions => {
    const links = linkActions(session)
    const original = links.original?.open ?? null
    return {
      ...(isClaudeDesktopOnlySession(session)
        ? claudeDesktopOnlyRowActions(session, sources, t, original)
        : resolveSidebarSessionRowActions(session, sources, t, original)),
      links
    }
  }
  // A cloud row that is a Remote Control session of this computer opens its own copy here.
  const openLocal = (profileId: string, title: string): boolean => {
    const matches = groups
      .flatMap((group) => [...group.sessions, ...[...group.children.values()].flat()])
      .filter((session) => {
        const info = describe(session)
        return (
          info.desktopProfileIds.includes(profileId) &&
          (cloudTitleMatches(info.desktopTitle, title) || cloudTitleMatches(session.title, title))
        )
      })
      .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
    const open = matches[0] ? actionsFor(matches[0]).open : null
    open?.()
    return open !== null
  }

  if (!showRows) {
    return null
  }
  return (
    <div
      className="worktree-sidebar-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-2"
      data-sidebar-sessions-list=""
    >
      <SidebarProfileSwitch
        profiles={profiles}
        value={profile ?? ALL_PROFILES}
        onChange={chooseProfile}
      />
      <SidebarCloudSessions
        profiles={profiles}
        chosen={profile ?? ALL_PROFILES}
        worktreeId={activeWorktreeId ?? null}
        openLocal={openLocal}
        rowState={cloudRowState}
        linkActions={cloudLinkActions}
      />
      {merged.length === 0 ? (
        <div className="px-2 py-1.5 text-[13px] text-muted-foreground">
          {error ??
            (loading || scopePending
              ? t('sidebar.sessions.loading', 'Loading sessions…')
              : t('sidebar.sessions.empty', 'No sessions yet'))}
        </div>
      ) : (
        merged.map((group) => {
          const repo = group.repoId ? repos.find((entry) => entry.id === group.repoId) : undefined
          return (
            <SidebarSessionGroup
              key={group.key}
              group={group}
              collapsed={collapsedGroups.has(group.key)}
              onToggle={() => toggleGroup(group.key)}
              expanded={expandedGroups.has(group.key)}
              onExpand={() => expandGroup(group.key)}
              foldedParents={foldedParents}
              onToggleParent={toggleParent}
              describe={describe}
              getOriginalPaneTarget={paneActions.getOriginalPaneTarget}
              onCreate={
                repo
                  ? () => openHeaderCreateComposer(repo, { pinHost: true })
                  : group.folder
                    ? () => createInFolder(group.folder ?? null)
                    : undefined
              }
              bots={botsForFolder(repo?.path ?? group.folder ?? null)}
              mark={
                repo ? (
                  <RepoMark repo={repo} />
                ) : group.folder ? (
                  <Folder className="size-3.5 text-muted-foreground" />
                ) : null
              }
              getActions={actionsFor}
            />
          )
        })
      )}
      {launchActions.continuationOpen && (
        <AgentSessionContinuationDialog
          open
          request={launchActions.continuationRequest}
          onOpenChange={launchActions.handleContinuationDialogOpenChange}
        />
      )}
    </div>
  )
}
