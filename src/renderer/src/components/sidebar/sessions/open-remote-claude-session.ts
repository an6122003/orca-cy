// Opens a cloud session as a chat in Orca, like a session on this computer: its history is
// downloaded from claude.ai through the account's Orca browser sign-in, and the chat relays each
// message to the computer (or cloud) where the session keeps running.

import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store/index'
import { adoptAgentSessionLaunchVerdict } from '@/lib/agent-session/launch/routing/agent-session-launch-plan'
import { beginStructuredAgentSessionProvisionalLaunch } from '@/lib/agent-session/structured-agent-session-provisional-tab'
import { workspaceHasSleepingAgentSessions } from '@/lib/workspace/activation/worktree-agent-activation-gate'
import { openDesktopStructuredSession } from '@/lib/agent-session/open/activate-ai-vault-structured-session'
import {
  activateAiVaultResumeWorkspace,
  adoptingAgentOnHost
} from '@/components/right-sidebar/ai-vault/session-actions/ai-vault-session-resume-in-chat-launch'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  ClaudeRemoteSessionOpen,
  ClaudeRemoteSessionProgress
} from '../../../../../shared/claude-remote/claude-remote-session-types'
import {
  rememberRemoteClaudeChat,
  remoteClaudeChat,
  setRemoteClaudeDownload
} from './remote-claude-chats'
import {
  addFolderChatWorkspace,
  localChatWorkspace,
  type RemoteChatWorkspace
} from './remote-claude-workspace'
import {
  claudeArtifactBrowserProfile,
  openClaudeWebPage,
  type ClaudeArtifactAccount
} from '../../native-chat/tools/artifacts/claude-artifact-browser'

const SIGN_IN_URL = 'https://claude.ai/login'

/** Reopens the chat an earlier click made for this session; false when it is gone. */
async function reopenChat(
  providerSessionId: string,
  row: { profileId: string; title: string }
): Promise<boolean> {
  const chat = remoteClaudeChat(providerSessionId)
  if (!chat) {
    return false
  }
  const result = await openDesktopStructuredSession({
    kind: 'history',
    structuredSession: { sessionId: chat.sessionId, workspaceId: chat.workspaceId },
    agent: 'claude'
  }).catch(() => null)
  if (result?.kind !== 'opened') {
    return false
  }
  // Chats opened before rows showed their state learn their row here.
  if (chat.profileId !== row.profileId || chat.title !== row.title) {
    rememberRemoteClaudeChat(providerSessionId, { ...chat, ...row })
  }
  return true
}

/** The download toast's text for how far it got. */
function progressText(title: string, progress: ClaudeRemoteSessionProgress | null): string {
  if (!progress || progress.phase === 'finding') {
    return translate('sidebar.sessions.cloudFinding', 'Finding “{{title}}” on claude.ai…', {
      title
    })
  }
  if (progress.phase === 'saving') {
    return translate('sidebar.sessions.cloudSaving', 'Saving {{count}} messages of “{{title}}”…', {
      title,
      count: progress.messages
    })
  }
  return translate(
    'sidebar.sessions.cloudDownloadingCount',
    'Downloading “{{title}}”: {{count}} messages so far…',
    { title, count: progress.messages }
  )
}

/** Downloads the session, showing how far it got in a toast and on its row. */
async function prepare(input: {
  profileId: string
  title: string
  partition: string
  cwd: string | null
}): Promise<ClaudeRemoteSessionOpen> {
  const { profileId, title } = input
  const requestId = createNonSecureContextUuid()
  const loading = toast.loading(progressText(title, null))
  setRemoteClaudeDownload(profileId, title, 0)
  const stop = window.api.sessionLinks.onRemoteClaudeProgress((progress) => {
    if (progress.requestId === requestId) {
      toast.loading(progressText(title, progress), { id: loading })
      setRemoteClaudeDownload(profileId, title, progress.messages)
    }
  })
  try {
    return await window.api.sessionLinks
      .prepareRemoteClaudeSession({ ...input, requestId })
      .catch((error: unknown): ClaudeRemoteSessionOpen => ({
        status: 'error',
        message: error instanceof Error ? error.message : String(error)
      }))
  } finally {
    stop()
    toast.dismiss(loading)
    setRemoteClaudeDownload(profileId, title, null)
  }
}

/** The workspace the chat opens in; the folder the history was saved for gets added when no
 *  workspace is on this computer yet. */
async function chatWorkspace(
  picked: RemoteChatWorkspace | null,
  cwd: string
): Promise<RemoteChatWorkspace | null> {
  if (picked) {
    return picked
  }
  const added = await addFolderChatWorkspace(cwd).catch(() => null)
  if (!added) {
    toast.error(
      translate(
        'sidebar.sessions.cloudNoWorkspace',
        'Orca could not add {{folder}} as a project for the chat.',
        { folder: cwd }
      )
    )
  }
  return added
}

/** Shows the workspace the chat opens in, as resuming a session in a chat does. */
function showWorkspace(worktreeId: string): boolean {
  return useAppStore.getState().activeWorktreeId === worktreeId
    ? true
    : activateAiVaultResumeWorkspace(worktreeId, LOCAL_EXECUTION_HOST_ID)
}

/** The chat a cloud session opened as, or why it did not. */
export type RemoteClaudeOpenResult =
  | { kind: 'opened'; sessionId: string; workspaceId: string }
  | { kind: 'failed'; message: string }

function failed(message: string): RemoteClaudeOpenResult {
  return { kind: 'failed', message }
}

/** The chat takes the session's claude.ai title, as the Claude app shows it, instead of its first
 *  message; a name the user gave it stays (`legacyAlias` never overwrites one). */
function nameAfterCloudTitle(sessionId: string, title: string): void {
  const name = title.trim()
  if (!name) {
    return
  }
  void callRuntimeRpc({ kind: 'local' }, 'agentSession.rename', {
    sessionId,
    name,
    legacyAlias: true
  }).catch((error: unknown) => console.warn('[remote-claude] naming the chat failed', error))
}

export async function openRemoteClaudeSession(input: {
  profileId: string
  title: string
  /** The workspace on screen; another on this computer is used when it is elsewhere. */
  activeWorktreeId: string | null
  account: ClaudeArtifactAccount
  /** Asked from a phone: the chat is made here without changing what this window shows. */
  background?: boolean
}): Promise<RemoteClaudeOpenResult> {
  const { profileId, title, account, background = false } = input
  const picked = localChatWorkspace(input.activeWorktreeId)
  const profile = await claudeArtifactBrowserProfile(account)
  if (!profile) {
    const message = translate(
      'sidebar.sessions.cloudNoBrowser',
      'Orca could not make a browser profile for claude.ai.'
    )
    toast.error(message)
    return failed(message)
  }
  const opened = await prepare({
    profileId,
    title,
    partition: profile.partition,
    cwd: picked?.path ?? null
  })
  if (opened.status === 'signin') {
    const message = translate(
      'sidebar.sessions.cloudSignIn',
      'Sign in to claude.ai as {{account}} beside the chat once, then click “{{title}}” again.',
      { account: account.who, title }
    )
    toast.info(message)
    const target = background ? null : await chatWorkspace(picked, opened.cwd)
    if (target) {
      void openClaudeWebPage(SIGN_IN_URL, target.worktreeId, account)
    }
    return failed(message)
  }
  if (opened.status === 'not-found') {
    const message = translate(
      'sidebar.sessions.cloudNotFound',
      '“{{title}}” is not on claude.ai as {{account}}.',
      { title, account: account.who }
    )
    toast.error(message)
    return failed(message)
  }
  if (opened.status === 'error') {
    toast.error(opened.message)
    return failed(opened.message)
  }
  const linked = remoteClaudeChat(opened.providerSessionId)
  if (background && linked) {
    nameAfterCloudTitle(linked.sessionId, title)
    return { kind: 'opened', sessionId: linked.sessionId, workspaceId: linked.workspaceId }
  }
  if (!background && linked && (await reopenChat(opened.providerSessionId, { profileId, title }))) {
    nameAfterCloudTitle(linked.sessionId, title)
    return { kind: 'opened', sessionId: linked.sessionId, workspaceId: linked.workspaceId }
  }
  const workspace = await chatWorkspace(picked, opened.cwd)
  if (!workspace) {
    return failed(
      translate(
        'sidebar.sessions.cloudNoWorkspace',
        'Orca could not add {{folder}} as a project for the chat.',
        {
          folder: opened.cwd
        }
      )
    )
  }
  const { worktreeId } = workspace
  const executionHostId = LOCAL_EXECUTION_HOST_ID
  const agent = await adoptingAgentOnHost('claude', worktreeId, executionHostId)
  // A workspace with sleeping chats is shown once the new chat exists, so they stay asleep.
  const waitForCreate = workspaceHasSleepingAgentSessions(useAppStore.getState(), worktreeId)
  const launch = beginStructuredAgentSessionProvisionalLaunch({
    plan: adoptAgentSessionLaunchVerdict({
      route: 'structured-native-chat',
      requestId: createNonSecureContextUuid(),
      agent,
      worktreeId,
      executionHostId,
      resumeFrom: { providerSessionId: opened.providerSessionId }
    }),
    hooks: {},
    beforeOpen: waitForCreate || background ? undefined : () => showWorkspace(worktreeId)
  })
  if (!launch) {
    return failed(translate('sidebar.sessions.cloudOpenFailed', 'Orca could not open the chat.'))
  }
  const settlement = await launch.settlement
  if (settlement.kind === 'structured') {
    if (waitForCreate && !background) {
      showWorkspace(worktreeId)
    }
    rememberRemoteClaudeChat(opened.providerSessionId, {
      sessionId: settlement.sessionId,
      workspaceId: worktreeId,
      profileId,
      title
    })
    nameAfterCloudTitle(settlement.sessionId, title)
    return { kind: 'opened', sessionId: settlement.sessionId, workspaceId: worktreeId }
  }
  const message =
    settlement.kind === 'failed'
      ? settlement.error instanceof Error
        ? settlement.error.message
        : String(settlement.error)
      : translate('sidebar.sessions.cloudOpenFailed', 'Orca could not open the chat.')
  if (settlement.kind === 'failed' && !settlement.notified) {
    toast.error(message)
  }
  return failed(message)
}
