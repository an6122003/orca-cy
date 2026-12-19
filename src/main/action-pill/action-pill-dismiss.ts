// Leaving an item without answering it, as Orca's own view of each offers: a chat card's Cancel or
// its async question's Skip, a bot item's Cancel, an access request's Decline, and otherwise a hide
// on this computer that lasts until the item changes.
import { chatPaneKeySessionId } from '../../shared/agent-session/view/chat-pane-address'
import type { ActionPillAnswerResult } from '../../shared/action-pill/action-pill-types'
import { declineAccessRequest } from './action-pill-access'
import { cancelBotItem, type ActionPillBotItemReader } from './action-pill-bot-items'
import {
  cancelActionPillChatPrompt,
  skipActionPillChatQuestion,
  type ActionPillChat
} from './action-pill-chat-prompt'
import type { ActionPillDismissals } from './action-pill-dismissals'
import {
  botGroupRevision,
  type ActionPillAgentEntry,
  type ActionPillEntry
} from './action-pill-items'
import type { ActionPillPaneJudgement } from './action-pill-liveness'
import type { ActionPillRpc } from './action-pill-rpc'

export type ActionPillDismissDeps = {
  chat: ActionPillChat | null
  rpc: ActionPillRpc
  botItems: ActionPillBotItemReader
  dismissals: Pick<ActionPillDismissals, 'hide'>
  /** The pane as it stands now, not as it was listed. */
  judge: (paneKey: string) => ActionPillPaneJudgement
}

const REFUSED: ActionPillAnswerResult = { ok: false }

async function dismissPane(
  entry: ActionPillAgentEntry,
  key: string | undefined,
  deps: ActionPillDismissDeps
): Promise<ActionPillAnswerResult> {
  const now = deps.judge(entry.paneKey)
  if (now.liveness === 'expired') {
    return { ok: true, gone: true }
  }
  const sessionId = chatPaneKeySessionId(entry.paneKey)
  switch (now.dismiss) {
    case 'cancel-request':
      return sessionId ? cancelActionPillChatPrompt(deps.chat, sessionId, key) : REFUSED
    case 'skip':
      return sessionId ? skipActionPillChatQuestion(deps.chat, sessionId) : REFUSED
    case 'cancel-item':
    case 'decline':
    case 'dismiss':
    case 'clear':
      await deps.dismissals.hide(entry.id, entry.revision)
      return { ok: true }
  }
}

export async function dismissActionPillEntry(
  entry: ActionPillEntry,
  key: string | undefined,
  deps: ActionPillDismissDeps
): Promise<ActionPillAnswerResult> {
  switch (entry.kind) {
    case 'agent':
      return dismissPane(entry, key, deps)
    case 'bot':
      return cancelBotItem(deps.botItems, deps.rpc, entry.bot.id, entry.item.uid)
    case 'bot-group':
      await deps.dismissals.hide(entry.id, botGroupRevision(entry.count))
      return { ok: true }
    case 'access':
      return declineAccessRequest(deps.rpc, entry.access.request)
  }
}
