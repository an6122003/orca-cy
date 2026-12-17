// A remote session's subagents, caught up from its transcript: each opens its card where it starts,
// as the live chat writes one, and the card takes its ending once every row is read.

import type { AgentJournalItemBody } from '../../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentJournalItemIdentity } from '../../../shared/agent-session/journal/agent-session-journal-identity'
import type { AgentJournalTurnScope } from '../../../shared/agent-session/journal/agent-session-journal-turn-scope'
import { agentJournalItemKey } from '../../../shared/agent-session/journal/agent-session-journal-item-key'
import { agentJournalLinkageFields } from '../../../shared/agent-session/journal/agent-session-journal-producer'
import type { JournalReplacementItem } from '../../native-chat/agent-session-journal/context-epochs/journal-epoch-replacement'
import { createClaudeSubagentImport } from '../../native-chat/agent-session-journal/history-import/journal-claude-subagent-import'
import type { StructuredAgentSessionItemAppendOptions } from '../../native-chat/agent-session-wire/journal-ingress/structured-agent-session-event-sink'

export function claudeTranscriptSubagentCards(
  append: (
    identity: AgentJournalItemIdentity,
    body: AgentJournalItemBody,
    options: StructuredAgentSessionItemAppendOptions
  ) => unknown,
  /** The scope a card takes when it opens; its ending keeps it. */
  scope: () => AgentJournalTurnScope
) {
  const cards = createClaudeSubagentImport()
  const scopes = new Map<string, AgentJournalTurnScope>()
  const write = (card: JournalReplacementItem): void => {
    const key = agentJournalItemKey(card.identity)
    const turnScope = scopes.get(key) ?? scope()
    scopes.set(key, turnScope)
    append(card.identity, card.body, { turnScope, ...agentJournalLinkageFields(card) })
  }
  return {
    observe: (row: Record<string, unknown>): void => cards.observeRow(row).cards.forEach(write),
    finish: (): void => cards.finish().forEach(write)
  }
}
