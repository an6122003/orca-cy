// The private action pill's wire: what main tells the pill window, and what the pill asks back.

/** Collapsed state carries a count only, never a title, so nothing private reaches the screen. */
export type ActionPillState = {
  count: number
  expanded: boolean
}

/** One waiting thing, as the expanded list names it. Sent only after the person opens the pill. */
export type ActionPillItem =
  | { id: string; kind: 'agent'; title: string }
  | { id: string; kind: 'bot'; botName: string; count: number }
  | { id: string; kind: 'access'; botName: string; person: string }

export type ActionPillOption = { id: string; label: string; description?: string }

/** A prompt the pill can answer in place, through the chat's own answer path. */
export type ActionPillPrompt =
  | {
      kind: 'approval'
      itemId: string
      revision: number
      tool: string
      summary?: string
      options: ActionPillOption[]
    }
  | {
      kind: 'question'
      itemId: string
      revision: number
      question: string
      header?: string
      options: ActionPillOption[]
      /** The agent takes a typed reply. */
      acceptsText: boolean
    }

/** What picking an item shows: its prompt, or what is known of it when only Orca can answer. */
export type ActionPillDetail =
  | { kind: 'prompt'; prompt: ActionPillPrompt }
  | { kind: 'open-only'; text?: string }

export type ActionPillAnswer = {
  id: string
  itemId: string
  revision: number
} & ({ optionId: string } | { text: string })

export type ActionPillAnswerResult = { ok: boolean }

export const ACTION_PILL_STATE_CHANNEL = 'actionPill:state'

const MAX_ID_LENGTH = 2048
const MAX_TEXT_LENGTH = 16_000

function isBoundedString(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max
}

export function isActionPillItemId(value: unknown): value is string {
  return isBoundedString(value, MAX_ID_LENGTH)
}

export function readActionPillAnswer(value: unknown): ActionPillAnswer | null {
  if (!value || typeof value !== 'object') {
    return null
  }
  const id = 'id' in value ? value.id : undefined
  const itemId = 'itemId' in value ? value.itemId : undefined
  const revision = 'revision' in value ? value.revision : undefined
  if (
    !isActionPillItemId(id) ||
    !isBoundedString(itemId, MAX_ID_LENGTH) ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision)
  ) {
    return null
  }
  const optionId = 'optionId' in value ? value.optionId : undefined
  if (isBoundedString(optionId, MAX_ID_LENGTH)) {
    return { id, itemId, revision, optionId }
  }
  const text = 'text' in value ? value.text : undefined
  return isBoundedString(text, MAX_TEXT_LENGTH) && text.trim()
    ? { id, itemId, revision, text }
    : null
}
