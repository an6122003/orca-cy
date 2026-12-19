// Whether a pane the Agents list counts as Needs you still waits on the person. The list keeps a
// wait it can no longer see on purpose, so nothing is missed; the pill answers, so it goes by the
// evidence Orca's own views use: the chat host's status for a chat, the agent's status row for a
// terminal agent.
import type { AgentSessionStatusSummary } from '../../shared/agent-session/agent-session-wire'
import { chatPaneKeySessionId } from '../../shared/agent-session/view/chat-pane-address'
import type { AgentStatusIpcPayload } from '../../shared/agent-status/contracts/agent-status-ipc-payload'
import { AGENT_STATUS_STALE_AFTER_MS } from '../../shared/agent-status/contracts/agent-status-freshness'
import type { ActionPillDismissKind } from '../../shared/action-pill/action-pill-types'
import type { ActionPillChat } from './action-pill-chat-prompt'
import { latestPaneRow } from './action-pill-describe'

/** `expired` is provably over and leaves the pill; `unverified` can't be told and shows as Expired. */
export type ActionPillLiveness = 'live' | 'expired' | 'unverified'

export type ActionPillPaneJudgement = {
  liveness: ActionPillLiveness
  dismiss: ActionPillDismissKind
}

export type ActionPillChatStatus = Pick<AgentSessionStatusSummary, 'status' | 'awaitsAnswer'>

export type ActionPillPaneRow = Pick<
  AgentStatusIpcPayload,
  'state' | 'receivedAt' | 'evidenceObservedAt' | 'restoredUnconfirmed'
>

const EXPIRED: ActionPillPaneJudgement = { liveness: 'expired', dismiss: 'dismiss' }
const UNVERIFIED: ActionPillPaneJudgement = { liveness: 'unverified', dismiss: 'clear' }
// Another computer's agent: only its own Orca can read it, so the list's word stands.
const ELSEWHERE: ActionPillPaneJudgement = { liveness: 'live', dismiss: 'dismiss' }

/** The chat card's rule: a prompt shows while the host's status holds one for the chat's current
 *  generation, and an async question while the chat waits on the next message. Anything else means
 *  the turn ended or was cancelled, the prompt was answered or replaced, or the chat closed. */
export function judgeChatPane(evidence: {
  /** Whether this computer's chat host runs; before it does, nothing here can be read. */
  hostReady: boolean
  /** Whether that host keeps this chat; a chat it doesn't know runs elsewhere. */
  known: boolean
  /** The host's published status for the chat; none once it closed. */
  status: ActionPillChatStatus | undefined
}): ActionPillPaneJudgement {
  if (!evidence.hostReady) {
    return UNVERIFIED
  }
  if (!evidence.known) {
    return ELSEWHERE
  }
  if (evidence.status?.status === 'attention') {
    return { liveness: 'live', dismiss: 'cancel-request' }
  }
  return evidence.status?.awaitsAnswer === true ? { liveness: 'live', dismiss: 'skip' } : EXPIRED
}

/** A terminal agent waits while its status row says so; a row gone quiet past the stale window, or
 *  restored from before a restart, no longer proves it. */
export function judgeTerminalPane(
  row: ActionPillPaneRow | null,
  now: number
): ActionPillPaneJudgement {
  if (!row) {
    return ELSEWHERE
  }
  if (row.state !== 'blocked' && row.state !== 'waiting') {
    return EXPIRED
  }
  const observedAt = row.evidenceObservedAt ?? row.receivedAt
  const fresh = row.restoredUnconfirmed !== true && now - observedAt <= AGENT_STATUS_STALE_AFTER_MS
  return fresh ? { liveness: 'live', dismiss: 'dismiss' } : UNVERIFIED
}

export type ActionPillPaneEvidence = {
  chat: Pick<ActionPillChat, 'readStatusSummary' | 'deps'> | null
  rows: readonly AgentStatusIpcPayload[]
  now: number
}

/** A pane as it stands now: a chat by its host's status, a terminal agent by its status row. */
export function judgePane(
  paneKey: string,
  evidence: ActionPillPaneEvidence
): ActionPillPaneJudgement {
  const sessionId = chatPaneKeySessionId(paneKey)
  if (sessionId === null) {
    return judgeTerminalPane(latestPaneRow(evidence.rows, paneKey), evidence.now)
  }
  const { chat } = evidence
  return judgeChatPane({
    hostReady: chat !== null,
    known: Boolean(chat?.deps.store.getConversation(sessionId)),
    status: chat?.readStatusSummary(sessionId)
  })
}
