import React, { useState } from 'react'
import { ChevronDown, Cloud, LoaderCircle, MoreHorizontal, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { launchAiVaultSessionAndReveal } from '@/lib/agent-session/resume/history/launch-ai-vault-session-and-reveal'
import type {
  ClaudeCloudSession,
  ClaudeDesktopProfileLogin
} from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import {
  REMOTE_CONTROL_ORIGIN,
  groupCloudRowsByProject
} from '../../../../../shared/sessions-view/cloud-project-groups'
import { useClaudeDesktopProfileNames } from '../../status-bar/accounts/claude-desktop-profile-names'
import {
  CLAUDE_CLOUD_SESSIONS_URL,
  claudeTeleportCommand,
  cloudSessionProfiles,
  orcaClaudeAccountIdForLogin
} from './sidebar-cloud-sessions'
import { claudeArtifactAccount } from '../../native-chat/tools/artifacts/use-claude-artifact-account'
import type { ClaudeArtifactAccount } from '../../native-chat/tools/artifacts/claude-artifact-browser'
import { useCloudSessionDetails } from './use-cloud-session-details'
import { openRemoteClaudeSession } from './open-remote-claude-session'
import { useRedownloadRemoteClaudeSession } from './use-redownload-remote-claude-session'
import { useClaudeCloudSessions } from './use-claude-cloud-sessions'
import { SidebarCloudSessionRow } from './SidebarCloudSessionRow'
import { SidebarCloudProjectGroup } from './SidebarCloudProjectGroup'
import { nestCloudSessions, type CloudTreeRow } from './sidebar-cloud-nesting'
import type { CloudRowState } from './use-cloud-row-state'
import type { CloudSessionLinkActions } from './use-cloud-session-links'

const PICKER_KEY = 'orca.sidebarSessions.cloudPicker'
const OPEN_KEY = 'orca.sidebarSessions.cloudOpen'
const ROW = 'flex h-7 w-full min-w-0 items-center gap-1.5 rounded-md px-2 text-left text-[13px]'

type Profile = { id: string; label: string; login: ClaudeDesktopProfileLogin }

function readOpen(): Set<string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]')
    return new Set(Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

function CloudProfile({
  profile,
  account,
  showName,
  terminal,
  onTerminalChange,
  openLocal,
  pullInTerminal,
  openRemote,
  redownload,
  rowState,
  linkActions
}: {
  profile: Profile
  /** The claude.ai account its sessions belong to, for what claude.ai says about each. */
  account: ClaudeArtifactAccount
  showName: boolean
  terminal: boolean
  onTerminalChange: (terminal: boolean) => void
  openLocal: (profileId: string, title: string) => boolean
  pullInTerminal: (profile: Profile, title?: string) => void
  openRemote: (profile: Profile, title: string) => void
  /** Replaces the row's chat with a fresh download. */
  redownload: (profile: Profile, title: string) => void
  rowState: (profileId: string, title: string) => CloudRowState
  linkActions: CloudSessionLinkActions
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(() => readOpen().has(profile.id))
  const { state, load } = useClaudeCloudSessions(profile.id, open && !terminal)
  const detailsOf = useCloudSessionDetails(account.key, state.status === 'ok' ? state : null)
  // Sub-sessions show under their parent until folded, as in Claude.
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set())
  const fold = (key: string): void =>
    setFolded((current) => {
      const next = new Set(current)
      if (!next.delete(key)) {
        next.add(key)
      }
      return next
    })
  const toggle = (): void => {
    if (terminal) {
      pullInTerminal(profile)
      return
    }
    const next = readOpen()
    if (open) {
      next.delete(profile.id)
    } else {
      next.add(profile.id)
    }
    localStorage.setItem(OPEN_KEY, JSON.stringify([...next]))
    setOpen(!open)
  }
  const pick = (session: ClaudeCloudSession): void => {
    // A session on this computer opens its own copy; any other opens as a chat here that keeps
    // running where it runs.
    if (!openLocal(profile.id, session.title)) {
      openRemote(profile, session.title)
    }
  }
  const row = ({
    session,
    key,
    depth,
    children
  }: CloudTreeRow<ClaudeCloudSession>): React.JSX.Element => (
    <SidebarCloudSessionRow
      key={`${session.index}:${session.title}`}
      session={session}
      details={detailsOf(session.title)}
      state={rowState(profile.id, session.title)}
      onOpen={() => pick(session)}
      onRedownload={() => redownload(profile, session.title)}
      links={linkActions({
        profileId: profile.id,
        accountKey: account.key,
        title: session.title,
        details: detailsOf(session.title)
      })}
      depth={depth}
      subSessions={
        key && children > 0
          ? { count: children, open: !folded.has(key), onToggle: () => fold(key) }
          : null
      }
    />
  )
  const sessionRows = (sessions: readonly ClaudeCloudSession[]): React.ReactNode => {
    const rows = nestCloudSessions(sessions, (session) => detailsOf(session.title), folded)
    const groups = groupCloudRowsByProject(rows, {
      depth: (one) => one.depth,
      repository: (one) => detailsOf(one.session.title)?.repository ?? null
    })
    // Until claude.ai says where any of them works, a lone "No project" would say nothing.
    if (groups.every((group) => group.repository === null)) {
      return rows.map(row)
    }
    return groups.map((group) => (
      <SidebarCloudProjectGroup
        key={group.repository ?? ''}
        label={group.label}
        repository={group.repository}
        onComputer={group.rows.some((one) => one.session.origin === REMOTE_CONTROL_ORIGIN)}
      >
        {group.rows.map(row)}
      </SidebarCloudProjectGroup>
    ))
  }
  const label = showName
    ? t('sidebar.sessions.cloudSessionsOf', 'Cloud · {{profile}}', { profile: profile.label })
    : t('sidebar.sessions.cloudSessions', 'Cloud sessions')
  return (
    <div className="group/cloud">
      <div className="flex min-w-0 items-center">
        <button
          type="button"
          onClick={toggle}
          className={cn(
            ROW,
            'text-muted-foreground hover:bg-worktree-sidebar-accent/35 hover:text-foreground'
          )}
        >
          <Cloud className="size-3.5 shrink-0" />
          <span className="min-w-0 truncate">{label}</span>
          {terminal ? null : (
            <ChevronDown
              className={cn('size-3.5 shrink-0 transition-transform', !open && '-rotate-90')}
            />
          )}
        </button>
        {open && !terminal ? (
          <button
            type="button"
            aria-label={t('sidebar.sessions.cloudRefresh', 'Refresh')}
            onClick={() => load()}
            className="hidden size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground group-hover/cloud:flex"
          >
            <RefreshCw className="size-3.5" />
          </button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={t('sidebar.sessions.cloudOptions', 'Cloud session options')}
              className="hidden size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground group-hover/cloud:flex data-[state=open]:flex"
            >
              <MoreHorizontal className="size-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuCheckboxItem
              checked={terminal}
              onCheckedChange={(on) => onTerminalChange(on === true)}
            >
              {t('sidebar.sessions.cloudUseTerminal', 'Use the terminal picker')}
            </DropdownMenuCheckboxItem>
            <DropdownMenuItem
              onSelect={() => openAppHttpLink(CLAUDE_CLOUD_SESSIONS_URL, { destination: 'system' })}
            >
              {t('sidebar.sessions.cloudOpenWeb', 'Open claude.ai/code')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {open && !terminal ? (
        <div className="mb-1 pl-3">
          {state.status === 'loading' || state.status === 'idle' ? (
            <div className={cn(ROW, 'text-muted-foreground')}>
              <LoaderCircle className="size-3.5 animate-spin" />
              {t('sidebar.sessions.cloudLoading', 'Asking Claude…')}
            </div>
          ) : state.status === 'needs-trust' ? (
            <div className="flex flex-col gap-1.5 px-2 py-1 text-[12px] leading-4 text-muted-foreground">
              {t(
                'sidebar.sessions.cloudTrust',
                'To list cloud sessions, Claude needs to trust Orca’s empty helper folder once.'
              )}
              <Button
                size="sm"
                variant="secondary"
                className="self-start"
                onClick={() => load({ trust: true })}
              >
                {t('sidebar.sessions.cloudTrustButton', 'Trust and list')}
              </Button>
            </div>
          ) : state.status === 'error' ? (
            <div className="flex flex-col gap-1.5 px-2 py-1 text-[12px] leading-4 text-muted-foreground">
              {state.message}
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => load()}>
                  {t('sidebar.sessions.cloudRetry', 'Try again')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => pullInTerminal(profile)}>
                  {t('sidebar.sessions.cloudOpenTerminal', 'Open in terminal')}
                </Button>
              </div>
            </div>
          ) : state.sessions.length === 0 ? (
            <div className={cn(ROW, 'text-muted-foreground')}>
              {t('sidebar.sessions.cloudEmpty', 'No cloud sessions')}
            </div>
          ) : (
            sessionRows(state.sessions)
          )}
        </div>
      ) : null}
    </div>
  )
}

/** Each shown profile's cloud sessions, listed by Claude Code's own picker run out of sight and
 *  opened as chats here; "Use the terminal picker" opens that picker in a terminal instead. */
export function SidebarCloudSessions({
  profiles,
  chosen,
  worktreeId,
  openLocal,
  rowState,
  linkActions
}: {
  profiles: readonly { id: string; label: string }[]
  chosen: string
  worktreeId: string | null
  /** Opens the session on this computer with that title, if there is one; false when not. */
  openLocal: (profileId: string, title: string) => boolean
  /** How each row's chat is doing, as session rows show it. */
  rowState: (profileId: string, title: string) => CloudRowState
  /** Each row's hand-offs to the Claude app and the bots. */
  linkActions: CloudSessionLinkActions
}): React.JSX.Element | null {
  const t = useTranslate()
  const names = useClaudeDesktopProfileNames(profiles.length)
  const [terminal, setTerminal] = useState(() => localStorage.getItem(PICKER_KEY) === 'terminal')
  const redownloadRow = useRedownloadRemoteClaudeSession()
  const shown = cloudSessionProfiles(profiles, chosen, names.loginByProfileId)
  if (shown.length === 0) {
    return null
  }
  const changeTerminal = (next: boolean): void => {
    localStorage.setItem(PICKER_KEY, next ? 'terminal' : 'list')
    setTerminal(next)
  }
  const pullInTerminal = (profile: Profile, title?: string): void => {
    if (!worktreeId) {
      toast.error(
        t(
          'sidebar.sessions.cloudNeedsProject',
          'Open a project first: the cloud session is pulled into it.'
        )
      )
      return
    }
    if (title) {
      toast.info(
        t('sidebar.sessions.cloudPickInTerminal', 'Pick “{{title}}” in the list', { title })
      )
    }
    void launchAiVaultSessionAndReveal({
      agent: 'claude',
      worktreeId,
      command: claudeTeleportCommand(profile.login)
    })
  }
  const accountOf = (profile: Profile): ClaudeArtifactAccount =>
    claudeArtifactAccount(orcaClaudeAccountIdForLogin(profile.login), null, names)
  // Opens in a workspace on this computer, picked or added on its own when none is on screen.
  const openRemote = (profile: Profile, title: string): void => {
    void openRemoteClaudeSession({
      profileId: profile.id,
      title,
      activeWorktreeId: worktreeId,
      account: accountOf(profile)
    })
  }
  const redownload = (profile: Profile, title: string): void => {
    void redownloadRow({
      profileId: profile.id,
      title,
      activeWorktreeId: worktreeId,
      account: accountOf(profile)
    })
  }
  return (
    <div className="mb-1 flex flex-col">
      {shown.map((profile) => (
        <CloudProfile
          key={profile.id}
          profile={profile}
          account={accountOf(profile)}
          showName={shown.length > 1}
          terminal={terminal}
          onTerminalChange={changeTerminal}
          openLocal={openLocal}
          pullInTerminal={pullInTerminal}
          openRemote={openRemote}
          redownload={redownload}
          rowState={rowState}
          linkActions={linkActions}
        />
      ))}
    </div>
  )
}
