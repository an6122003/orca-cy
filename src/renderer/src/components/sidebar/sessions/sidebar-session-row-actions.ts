import type { Translate } from '@/i18n/use-translate'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { isAntigravityReferenceSession } from '../../../../../shared/agent-session/lifecycle/provider-handles/antigravity-session-origin'
import { canContinueAiVaultSessionInNewSession } from '../../../../../shared/ai-vault/resume/ai-vault-session-continuation'
import {
  canJumpToAiVaultSessionWorktree,
  type AiVaultSessionWorktreeInfo
} from '../../../../../shared/ai-vault/session-display/ai-vault-session-worktree'
import { isAiVaultSessionInCurrentWorktree } from '../../right-sidebar/ai-vault/session-list/ai-vault-session-worktree-affordances'
import {
  aiVaultSessionResumeLabel,
  aiVaultSessionRowResumeGating,
  type AiVaultSessionResumeState
} from '../../right-sidebar/ai-vault/session-actions/ai-vault-session-resume'
import { resolveAiVaultSessionRowChatActions } from '../../right-sidebar/ai-vault/session-actions/ai-vault-session-chat-action'
import {
  canOpenAiVaultSessionLogInOrca,
  canUseLocalAiVaultSessionPathActions
} from '../../right-sidebar/ai-vault/session-actions/ai-vault-session-path-actions'
import type { AiVaultResumeInChatEligibility } from '../../right-sidebar/ai-vault/session-actions/ai-vault-session-resume-in-chat'
import type { AiVaultOriginalPaneTarget } from '../../right-sidebar/ai-vault/session-actions/ai-vault-original-pane'
import type { SidebarSessionRowActions } from './SidebarSessionRow'

export type SidebarSessionActionSources = {
  getOriginalPaneTarget: (session: AiVaultSession) => AiVaultOriginalPaneTarget | null
  isStructuredSessionOpen: (session: AiVaultSession) => boolean
  getWorktreeInfo: (session: AiVaultSession) => AiVaultSessionWorktreeInfo | null
  getSessionResumeState: (session: AiVaultSession) => AiVaultSessionResumeState
  getSessionResumeInChat: (session: AiVaultSession) => AiVaultResumeInChatEligibility
  onJumpToOriginalPane: (session: AiVaultSession) => void
  onJumpToWorktree: (worktreeId: string) => void
  onResume: (session: AiVaultSession, worktreeId?: string) => void
  onContinueInNewSession: (session: AiVaultSession, worktreeId: string) => void
  onResumeInNewChat: (session: AiVaultSession, workspaceId: string) => void
  onResumeInNewCli: (session: AiVaultSession, worktreeId: string) => void
  onCopyResume: (session: AiVaultSession, worktreeId?: string | null) => void
  onCopyId: (session: AiVaultSession) => void
  onCopyPath: (session: AiVaultSession) => void
  onOpenLog: (session: AiVaultSession) => void
  onRevealLog: (session: AiVaultSession) => void
  onOpenCwd: (session: AiVaultSession) => void
  onRevealArtifacts: (session: AiVaultSession) => void
  /** Session History's Delete (asks first); the Desktop record is archived after it. */
  onRequestDelete: (session: AiVaultSession) => void
  /** Archives a session Claude Desktop lists but this computer has no transcript for. */
  onArchiveInDesktop: (session: AiVaultSession) => void
}

/** The same gating Session History's rows use. A click jumps to the session's open pane, else
 *  opens it as an Orca chat when its folder is in a project, else resumes it in a terminal. An
 *  Antigravity app conversation opens in Antigravity: its only resume starts a new CLI chat that
 *  reads the old transcript, which stays in the menu as Continue in CLI. */
export function resolveSidebarSessionRowActions(
  session: AiVaultSession,
  sources: SidebarSessionActionSources,
  t: Translate,
  openOriginal: (() => void) | null = null
): Omit<SidebarSessionRowActions, 'links'> {
  const originalPaneTarget = sources.getOriginalPaneTarget(session)
  const structuredSessionOpen = sources.isStructuredSessionOpen(session)
  const worktreeInfo = sources.getWorktreeInfo(session)
  const showJumpToWorktree = !isAiVaultSessionInCurrentWorktree(worktreeInfo)
  const worktreeJumpId =
    showJumpToWorktree && canJumpToAiVaultSessionWorktree(worktreeInfo)
      ? (worktreeInfo?.worktreeId ?? null)
      : null
  const resumeState = sources.getSessionResumeState(session)
  const chat = resolveAiVaultSessionRowChatActions({
    session,
    originalPaneTarget,
    structuredSessionOpen,
    resumeState,
    resumeInChat: sources.getSessionResumeInChat(session),
    searchHit: undefined
  })
  const gating = aiVaultSessionRowResumeGating(session, resumeState)
  const continuationWorktreeId = canContinueAiVaultSessionInNewSession(
    session,
    resumeState.worktreeId
  )
    ? resumeState.worktreeId
    : null
  const localPaths = canUseLocalAiVaultSessionPathActions(session.executionHostId)
  const resume = chat.resumeWorktreeId
    ? () => sources.onResume(session, chat.resumeWorktreeId ?? undefined)
    : null
  const jump = chat.canJumpToOriginalPane ? () => sources.onJumpToOriginalPane(session) : null
  const chatWorkspaceId = chat.resumeInNewChatWorkspaceId
  const openInChat = chatWorkspaceId
    ? () => sources.onResumeInNewChat(session, chatWorkspaceId)
    : null

  return {
    open:
      jump ??
      openInChat ??
      (isAntigravityReferenceSession(session) ? (openOriginal ?? null) : resume),
    menu: {
      resumeDisabled: chat.resumeDisabled,
      resumeHidden: structuredSessionOpen,
      resumeLabel: isAntigravityReferenceSession(session)
        ? t('aiVault.continueInCli', 'Continue in CLI')
        : aiVaultSessionResumeLabel(resumeState, t),
      onResume: () => resume?.(),
      onJumpToOriginalPane: jump ?? undefined,
      showJumpToWorktree,
      jumpWorkspaceId: worktreeInfo?.worktreeId,
      onJumpToWorktree: worktreeJumpId ? () => sources.onJumpToWorktree(worktreeJumpId) : undefined,
      onContinueInNewSession: continuationWorktreeId
        ? () => sources.onContinueInNewSession(session, continuationWorktreeId)
        : undefined,
      onResumeInNewChat: openInChat ?? undefined,
      onResumeInNewCli: chat.resumeInNewCliWorktreeId
        ? () => sources.onResumeInNewCli(session, chat.resumeInNewCliWorktreeId!)
        : undefined,
      onCopyResume: gating.canCopyResumeCommand
        ? () => sources.onCopyResume(session, resumeState.worktreeId)
        : undefined,
      onCopyId: () => sources.onCopyId(session),
      onCopyPath: () => sources.onCopyPath(session),
      onOpenLog: canOpenAiVaultSessionLogInOrca(session)
        ? () => sources.onOpenLog(session)
        : undefined,
      onRevealLog: localPaths ? () => sources.onRevealLog(session) : undefined,
      onOpenCwd: localPaths && session.cwd ? () => sources.onOpenCwd(session) : undefined,
      onRevealArtifacts:
        localPaths && session.antigravityArtifactPath
          ? () => sources.onRevealArtifacts(session)
          : undefined,
      deleteBlockedReason: null,
      onDelete: () => sources.onRequestDelete(session)
    }
  }
}

/** A Claude Desktop session with no transcript here (Claude Code clears old ones; Desktop keeps
 *  listing them): it opens in Desktop, which still has it. */
export function claudeDesktopOnlyRowActions(
  session: AiVaultSession,
  sources: Pick<SidebarSessionActionSources, 'onCopyId' | 'onArchiveInDesktop'>,
  t: Translate,
  openInDesktop: (() => void) | null
): Omit<SidebarSessionRowActions, 'links'> {
  return {
    open: openInDesktop,
    openHint: t(
      'sidebar.sessions.opensInClaudeDesktop',
      'Opens in Claude Desktop: this computer no longer has its transcript.'
    ),
    menu: {
      resumeDisabled: true,
      resumeHidden: true,
      resumeLabel: t('sidebar.sessions.resume', 'Resume'),
      onResume: () => undefined,
      showJumpToWorktree: false,
      onCopyId: () => sources.onCopyId(session),
      deleteBlockedReason: null,
      onDelete: () => sources.onArchiveInDesktop(session)
    }
  }
}
