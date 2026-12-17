// A remote session's transcript keeps each subagent's rows beside the conversation, every row
// naming the tool call that started it (`parent_tool_use_id`). History shows them as the live chat
// does: a card where the subagent starts, and its own rows inside it. Claude Code's own transcripts
// keep subagents in other files, so they never reach this.

import type { AgentJournalProducerLinkage } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import type { NativeChatSubagentBlock } from '../../../../shared/native-chat/native-chat-types'
import type { JournalReplacementItem } from '../context-epochs/journal-epoch-replacement'
import {
  subagentJournalBody,
  subagentJournalItemIdentity
} from '../item-lifecycle/journal-subagent-item'

const UNNAMED = 'subagent'

type Observed = {
  cards: JournalReplacementItem[]
  linkage: AgentJournalProducerLinkage | null
}
const NOTHING: Observed = { cards: [], linkage: null }

type Spawn = { label: string; agentType?: string; groupId: string; startedAt?: number }
type Card = { item: JournalReplacementItem; block: NativeChatSubagentBlock; failed: boolean }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function parse(line: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(line)
    return isRecord(value) ? value : null
  } catch {
    return null
  }
}

function contentOf(row: Record<string, unknown>): Record<string, unknown>[] {
  const message = isRecord(row.message) ? row.message : null
  return Array.isArray(message?.content) ? message.content.filter(isRecord) : []
}

function timeOf(row: Record<string, unknown>): number | undefined {
  const at = typeof row.timestamp === 'string' ? Date.parse(row.timestamp) : Number.NaN
  return Number.isFinite(at) ? at : undefined
}

export function createClaudeSubagentImport() {
  const spawns = new Map<string, Spawn>()
  const cards = new Map<string, Card>()
  /** The subagent each tool call came from; absent for the chat's own agent. */
  const callerOf = new Map<string, string>()

  const linkageFor = (agentId: string): AgentJournalProducerLinkage => {
    const parent = callerOf.get(agentId)
    return {
      agentId,
      providerParentRef: agentId,
      producerKind: 'agent',
      ...(parent && parent !== agentId ? { parentAgentId: parent } : {})
    }
  }

  const noteSpawns = (row: Record<string, unknown>, caller: string | null): void => {
    const message = isRecord(row.message) ? row.message : null
    for (const part of contentOf(row)) {
      const id = text(part.id)
      if (part.type !== 'tool_use' || !id) {
        continue
      }
      if (caller) {
        callerOf.set(id, caller)
      }
      const input = isRecord(part.input) ? part.input : null
      const agentType = text(input?.subagent_type)
      if (agentType || part.name === 'Agent' || part.name === 'Task') {
        spawns.set(id, {
          label: text(input?.description) ?? agentType ?? UNNAMED,
          ...(agentType ? { agentType } : {}),
          groupId: `history:${text(message?.id) ?? text(row.uuid) ?? id}`,
          startedAt: timeOf(row)
        })
      }
    }
  }

  const noteResults = (row: Record<string, unknown>): void => {
    for (const part of contentOf(row)) {
      const card = part.type === 'tool_result' ? cards.get(text(part.tool_use_id) ?? '') : null
      if (card) {
        card.failed = part.is_error === true
        card.block.settledAt = timeOf(row) ?? card.block.settledAt
      }
    }
  }

  const cardFor = (agentId: string, row: Record<string, unknown>): JournalReplacementItem => {
    const spawn = spawns.get(agentId)
    const parent = callerOf.get(agentId)
    const startedAt = spawn?.startedAt ?? timeOf(row)
    const block: NativeChatSubagentBlock = {
      type: 'subagent',
      id: agentId,
      label: spawn?.label ?? UNNAMED,
      state: 'completed',
      ...(startedAt !== undefined ? { startedAt } : {}),
      ...(spawn?.agentType ? { agentType: spawn.agentType } : {}),
      groupId: spawn?.groupId ?? 'thread',
      ...(parent ? { parentId: parent } : {}),
      run: agentId
    }
    const item: JournalReplacementItem = {
      identity: subagentJournalItemIdentity(agentId),
      body: subagentJournalBody(block),
      ...(startedAt !== undefined ? { observedAt: startedAt } : {}),
      ownerFence: 0,
      ...(parent ? linkageFor(parent) : {})
    }
    cards.set(agentId, { item, block, failed: false })
    return item
  }

  /** Reads one transcript row: the cards to put before its items (a subagent's first row opens
   *  its card) and the linkage its items carry (none for the chat's own agent). */
  const observeRow = (row: Record<string, unknown>): Observed => {
    const caller = text(row.parent_tool_use_id)
    noteSpawns(row, caller)
    noteResults(row)
    if (!caller) {
      return NOTHING
    }
    const opened = cards.has(caller) ? [] : [cardFor(caller, row)]
    const card = cards.get(caller)
    const message = isRecord(row.message) ? row.message : null
    if (card && row.type === 'assistant') {
      const model = text(message?.model)
      card.block.model = model && model !== '<synthetic>' ? model : card.block.model
      const said = contentOf(row)
        .flatMap((part) => (part.type === 'text' ? (text(part.text) ?? []) : []))
        .join('\n')
      card.block.lastMessage = said || card.block.lastMessage
    }
    if (card) {
      card.block.settledAt = timeOf(row) ?? card.block.settledAt
    }
    return { cards: opened, linkage: linkageFor(caller) }
  }

  return {
    observeRow,
    /** As {@link observeRow}, for a line of the file; only a line that may matter is parsed. */
    observe(line: string): Observed {
      const relevant =
        line.includes('"parent_tool_use_id":"') ||
        line.includes('"tool_use') ||
        line.includes('"tool_result"')
      const row = relevant ? parse(line) : null
      return row ? observeRow(row) : NOTHING
    },
    /** Writes each card's outcome once every row is read; the cards, to save again. */
    finish(): JournalReplacementItem[] {
      return [...cards.values()].map(({ item, block, failed }) => {
        item.body = subagentJournalBody({ ...block, state: failed ? 'failed' : 'completed' })
        return item
      })
    }
  }
}
