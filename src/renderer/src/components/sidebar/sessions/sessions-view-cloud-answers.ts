// A phone's cloud sessions, answered from this window the way their sidebar rows are: listed by
// Claude Code, detailed by claude.ai, opened as chats here and given to this computer's bots.

import { translate } from '@/i18n/i18n'
import { readHostBots } from '@/lib/bot-catalog-snapshot'
import type { ClaudeCloudSessionList } from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import { CLAUDE_CLOUD_SESSION_AGENT } from '../../../../../shared/claude-remote/claude-cloud-session-command'
import { claudeCloudSessionWebUrl } from '../../../../../shared/claude-remote/claude-cloud-session-links'
import type { ClaudeRemoteSessionDetails } from '../../../../../shared/claude-remote/claude-remote-session-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import type {
  SessionsViewCloudProfile,
  SessionsViewReply,
  SessionsViewRequest
} from '../../../../../shared/sessions-view/sessions-view-types'
import { currentClaudeDesktopProfileNames } from '../../status-bar/accounts/claude-desktop-profile-names'
import { claudeArtifactAccount } from '../../native-chat/tools/artifacts/use-claude-artifact-account'
import { existingClaudeArtifactBrowserProfile } from '../../native-chat/tools/artifacts/claude-artifact-browser'
import {
  cloudSessionProfiles,
  cloudTitleMatches,
  orcaClaudeAccountIdForLogin
} from './sidebar-cloud-sessions'
import { ALL_PROFILES } from './sidebar-profile-filter'
import type { CloudRowState } from './use-cloud-row-state'
import { currentRemoteClaudeChats, remoteClaudeChatForRow } from './remote-claude-chats'
import { openRemoteClaudeSession } from './open-remote-claude-session'
import { dropRemoteClaudeRowChat } from './use-redownload-remote-claude-session'
import { nestCloudSessions } from './sidebar-cloud-nesting'
import { sessionsViewBot } from './sessions-view-group-look'

/** What the Sessions list knows that these answers need. */
export type SessionsViewCloudContext = {
  profiles: readonly { id: string; label: string }[]
  rowState: (profileId: string, title: string) => CloudRowState
  activeWorktreeId: string | null
}

function cloudRowStateName(
  state: CloudRowState
): SessionsViewCloudProfile['sessions'][number]['state'] {
  if (state.needsYou) {
    return 'needs-you'
  }
  if (state.working) {
    return 'working'
  }
  return state.unread ? 'unread' : null
}

/** How claude.ai says a session is doing, for a row with no chat here. */
function detailState(
  detail: ClaudeRemoteSessionDetails | null
): SessionsViewCloudProfile['sessions'][number]['state'] {
  if (detail?.needsYou) {
    return 'needs-you'
  }
  if (detail?.working) {
    return 'working'
  }
  return detail?.unread ? 'unread' : null
}

type AccountBrowser = { partition: string; details: ClaudeRemoteSessionDetails[] }

/** The Orca browser profile signed in to claude.ai as an account, and what claude.ai lists there. */
async function readAccount(accountKey: string): Promise<AccountBrowser | null> {
  const browser = await existingClaudeArtifactBrowserProfile(accountKey).catch(() => null)
  if (!browser) {
    return null
  }
  const details = await window.api.sessionLinks
    .remoteClaudeSessionDetails({ partition: browser.partition })
    .catch(() => null)
  return { partition: browser.partition, details: details ?? [] }
}

/** The profiles whose cloud sessions the sidebar lists, each with its claude.ai account. */
function shownProfiles(context: SessionsViewCloudContext) {
  const names = currentClaudeDesktopProfileNames()
  return cloudSessionProfiles(context.profiles, ALL_PROFILES, names.loginByProfileId).map(
    (profile) => ({
      profile,
      account: claudeArtifactAccount(orcaClaudeAccountIdForLogin(profile.login), null, names)
    })
  )
}

function noProfile(): SessionsViewReply {
  return {
    kind: 'error',
    message: translate(
      'sidebar.sessions.cloudPhoneNoProfile',
      'That Claude profile is not on the computer.'
    )
  }
}

export async function listCloudForPhone(
  context: SessionsViewCloudContext
): Promise<SessionsViewReply> {
  const givenTo = window.api.sessionLinks
    .listBotSessions()
    .catch((): Record<string, string[]> => ({}))
  const profiles = await Promise.all(
    shownProfiles(context).map(async ({ profile, account }): Promise<SessionsViewCloudProfile> => {
      const [list, browser, botSessions] = await Promise.all([
        window.api.sessionLinks
          .listClaudeCloudSessions({ profileId: profile.id })
          .catch((error: unknown): ClaudeCloudSessionList => ({
            status: 'error',
            message: error instanceof Error ? error.message : String(error)
          })),
        readAccount(account.key),
        givenTo
      ])
      const chats = currentRemoteClaudeChats()
      const detailOf = (title: string): ClaudeRemoteSessionDetails | null =>
        browser?.details.find((entry) => cloudTitleMatches(entry.title, title)) ?? null
      return {
        id: profile.id,
        label: profile.label || account.who,
        problem:
          list.status === 'needs-trust'
            ? translate(
                'sidebar.sessions.cloudPhoneTrust',
                'Open Cloud sessions in Orca on the computer once to let Claude list them.'
              )
            : list.status === 'error'
              ? list.message
              : null,
        sessions:
          list.status !== 'ok'
            ? []
            : nestCloudSessions(list.sessions, (session) => detailOf(session.title)).map(
                ({ session, depth }) => {
                  const detail = detailOf(session.title)
                  const orcaId = detail?.orcaId ?? null
                  const linked = remoteClaudeChatForRow(chats, profile.id, session.title)
                  return {
                    title: session.title,
                    project: detail?.repository ?? null,
                    depth,
                    fork: detail?.fork ?? false,
                    origin: session.origin,
                    updated: session.updated,
                    model: detail?.model ?? null,
                    effort: detail?.effort ?? null,
                    context: detail?.context ?? null,
                    state:
                      cloudRowStateName(context.rowState(profile.id, session.title)) ??
                      detailState(detail),
                    chat: linked
                      ? { sessionId: linked.chat.sessionId, workspaceId: linked.chat.workspaceId }
                      : null,
                    webUrl: detail?.id ? claudeCloudSessionWebUrl(detail.id) : null,
                    botIds:
                      detail?.id && orcaId
                        ? Object.keys(botSessions).filter((id) => botSessions[id].includes(orcaId))
                        : null
                  }
                }
              )
      }
    })
  )
  return {
    kind: 'cloud',
    profiles,
    bots: readHostBots(LOCAL_EXECUTION_HOST_ID).map(sessionsViewBot)
  }
}

export async function openCloudForPhone(
  context: SessionsViewCloudContext,
  { profileId, title }: { profileId: string; title: string }
): Promise<SessionsViewReply> {
  const shown = shownProfiles(context).find(({ profile }) => profile.id === profileId)
  if (!shown) {
    return noProfile()
  }
  const opened = await openRemoteClaudeSession({
    profileId,
    title,
    activeWorktreeId: context.activeWorktreeId,
    account: shown.account,
    background: true
  })
  return opened.kind === 'opened'
    ? { kind: 'open-cloud', chat: { sessionId: opened.sessionId, workspaceId: opened.workspaceId } }
    : { kind: 'error', message: opened.message }
}

/** The sidebar menu's "Download again", asked from a phone, which confirms it there. */
export async function redownloadCloudForPhone(
  context: SessionsViewCloudContext,
  row: { profileId: string; title: string }
): Promise<SessionsViewReply> {
  const failure = await dropRemoteClaudeRowChat(row.profileId, row.title)
  return failure === null ? openCloudForPhone(context, row) : { kind: 'error', message: failure }
}

/** The sidebar menu's "Give to bot". The phone names the row; its ids and sign-in stay here. */
export async function giveCloudForPhone(
  context: SessionsViewCloudContext,
  request: Extract<SessionsViewRequest, { kind: 'give-cloud' }>
): Promise<SessionsViewReply> {
  const shown = shownProfiles(context).find(({ profile }) => profile.id === request.profileId)
  if (!shown) {
    return noProfile()
  }
  const browser = await readAccount(shown.account.key)
  const detail = browser?.details.find((entry) => cloudTitleMatches(entry.title, request.title))
  if (!browser || !detail?.id || !detail.orcaId) {
    return {
      kind: 'error',
      message: translate(
        'sidebar.sessions.cloudPhoneNotFound',
        "Orca couldn't find this session on claude.ai. Open it once in Orca, then try again."
      )
    }
  }
  await window.api.sessionLinks.setBotSession({
    botId: request.botId,
    agent: CLAUDE_CLOUD_SESSION_AGENT,
    sessionId: detail.orcaId,
    title: detail.title,
    attached: request.attached,
    cloud: { remoteId: detail.id, partition: browser.partition }
  })
  return { kind: 'give-cloud' }
}
