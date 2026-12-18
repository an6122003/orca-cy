// What the Sessions list shows, kept for a phone's Sessions view: the same groups, order and
// state, and how each row opens on the phone.

import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type {
  SessionsViewGroup,
  SessionsViewRow,
  SessionsViewRowState
} from '../../../../../shared/sessions-view/sessions-view-types'
import type { AiVaultResumeInChatEligibility } from '../../right-sidebar/ai-vault/session-actions/ai-vault-session-resume-in-chat'
import type { SidebarSessionInfo } from './sidebar-session-info'
import type { SidebarSessionsGroup } from './sidebar-sessions-groups'
import { isClaudeDesktopOnlySession } from './claude-desktop-only-sessions'
import type { SessionsViewGroupLook } from './sessions-view-group-look'
import { canPrepareSessionResume } from './sessions-view-prepare-resume-rules'

/** A phone reads this many rows a group at most. */
const MAX_ROWS = 60

export type SessionsViewSources = {
  describe: (session: AiVaultSession) => SidebarSessionInfo
  resumeInChat: (session: AiVaultSession) => AiVaultResumeInChatEligibility
  untitled: string
  /** A group with no folder of its own. */
  noFolder: string
  /** The group's project mark and bots, as its header draws them. */
  groupLook?: (group: SidebarSessionsGroup) => SessionsViewGroupLook
}

function rowState(info: SidebarSessionInfo): SessionsViewRowState {
  if (info.attention === 'needs-you') {
    return 'needs-you'
  }
  if (info.state === 'working') {
    return 'working'
  }
  return info.unread ? 'unread' : null
}

function updatedAt(session: AiVaultSession): number | null {
  const ms = Date.parse(session.updatedAt ?? session.modifiedAt ?? '')
  return Number.isFinite(ms) ? ms : null
}

function viewRow(
  session: AiVaultSession,
  nested: boolean,
  sources: SessionsViewSources
): SessionsViewRow {
  const info = sources.describe(session)
  const structured = session.structuredSession
  const chat = structured
    ? { sessionId: structured.sessionId, workspaceId: structured.workspaceId }
    : null
  // A Claude Desktop row has no scanned transcript to check; the phone asks for it by id instead.
  const eligibility =
    chat || isClaudeDesktopOnlySession(session) ? null : sources.resumeInChat(session)
  return {
    id: session.id,
    title:
      info.desktopTitle?.trim() ||
      session.title.trim() ||
      session.lastUserPrompt?.trim() ||
      sources.untitled,
    agent: session.agent,
    appLabel: info.appLabel,
    updatedAt: updatedAt(session),
    state: rowState(info),
    statusLine: info.statusLine,
    nested,
    fork: nested && info.fork,
    chat,
    resume:
      eligibility?.available === true
        ? { providerSessionId: session.sessionId, workspaceId: eligibility.workspaceId }
        : null,
    prepareResume: !chat && canPrepareSessionResume(session, eligibility),
    profileIds: info.profileIds
  }
}

/** The list's groups as a phone shows them, sub-sessions under their parent. */
export function sessionsViewGroups(
  groups: readonly SidebarSessionsGroup[],
  sources: SessionsViewSources
): SessionsViewGroup[] {
  return groups.flatMap((group) => {
    const rows: SessionsViewRow[] = []
    for (const session of group.sessions) {
      if (rows.length >= MAX_ROWS) {
        break
      }
      if (sources.describe(session).hidden) {
        continue
      }
      rows.push(viewRow(session, false, sources))
      for (const child of group.children.get(session.sessionId) ?? []) {
        rows.push(viewRow(child, true, sources))
      }
    }
    if (rows.length === 0) {
      return []
    }
    const look = sources.groupLook?.(group)
    return [{ key: group.key, label: group.label ?? sources.noFolder, rows, ...look }]
  })
}
