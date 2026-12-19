// The private action pill's wire: what main tells the pill window, and what the pill asks back.

export type ActionPillRect = { x: number; y: number; width: number; height: number }

/** The screen edge the pill sits against: it slides in from there and back out to it. */
export type ActionPillEdge = 'top' | 'bottom' | 'left' | 'right'

/** Where the pill and its panel are drawn, in the window's own coordinates. */
export type ActionPillLayout = {
  /** Changes whenever the window moves or resizes, so a redraw for it never animates. */
  id: number
  width: number
  height: number
  pill: ActionPillRect
  /** The opened panel: `anchor` is its top edge when it grows down, its bottom edge when it grows up. */
  panel: { x: number; width: number; anchor: number; maxHeight: number; grows: 'down' | 'up' }
  edge: ActionPillEdge | null
}

/** Where the page draws the pill or panel, in the frame of layout `layoutId`: the only part of the
 *  window that takes clicks. */
export type ActionPillShape = ActionPillRect & { layoutId: number }

/** Collapsed state carries a count only, never a title, so nothing private reaches the screen. */
export type ActionPillState = {
  count: number
  expanded: boolean
  layout: ActionPillLayout | null
}

/** A bot's face as Orca's bot list draws it; `picture` is an uploaded one, read by main. */
export type ActionPillBotFace = {
  name: string
  avatar: string | null
  avatarColor: string | null
  avatarOutfit: string | null
  picture: string | null
}

export type ActionPillWho =
  | { kind: 'agent'; agentType: string | null }
  | { kind: 'bot'; bot: ActionPillBotFace }

/** The quiet way out of an item without answering it, named by what it does: the chat card's
 *  Cancel, the chat's Skip, the bot item row's Cancel, the access request's Decline, or hidden on
 *  this computer until it changes (`clear` for one Orca can't confirm still waits). */
export type ActionPillDismissKind =
  | 'cancel-request'
  | 'skip'
  | 'cancel-item'
  | 'decline'
  | 'dismiss'
  | 'clear'

/** One waiting thing, as the expanded list names it. Sent only after the person opens the pill. */
export type ActionPillItem = {
  id: string
  kind: 'agent' | 'bot' | 'access'
  /** The chat's or item's title; for access, the person asking. */
  title: string
  who: ActionPillWho
  /** The project or workspace it runs in. */
  place?: string
  /** The computer it runs on, when that is not this one. */
  host?: string
  /** When it started waiting, in ms since the epoch. */
  since?: number
  /** A bot item's number, or the bot an access request is for. */
  context?: string
  /** A bot whose items could not be read one by one: how many wait. */
  count?: number
  dismiss: ActionPillDismissKind
  /** Orca can't confirm it still waits: its agent stopped reporting, or its chat can't be read. */
  expired?: true
}

/** How a choice reads: the grant is the main action, a refusal warns, the agent's pick stands out. */
export type ActionPillTone = 'allow' | 'deny' | 'recommended' | 'neutral'

export type ActionPillChoice = {
  id: string
  label: string
  description?: string
  preview?: string
  tone: ActionPillTone
}

export type ActionPillQuestion = {
  id: string
  header?: string
  text: string
  multi: boolean
  choices: ActionPillChoice[]
  /** Takes typed words: Other beside the choices, or the whole answer when there are none. */
  acceptsText: boolean
  /** May be left unanswered while another question is answered. */
  optional: boolean
}

/** A prompt the pill answers in place, through the same path Orca's own card uses. `key` names the
 *  prompt as shown, so an answer to one that has moved on is refused. */
export type ActionPillPrompt =
  | {
      kind: 'approval'
      key: string
      tool: string
      summary?: string
      choices: ActionPillChoice[]
    }
  | { kind: 'questions'; key: string; intro?: string; questions: ActionPillQuestion[] }
  | {
      kind: 'access'
      key: string
      person: string
      identity?: string
      botName: string
      place?: string
      /** The bot's list is full: the request can only be rejected here. */
      full: boolean
    }

/** What picking an item shows: its prompt, or what is known of it when only Orca can answer. */
export type ActionPillDetail =
  | { kind: 'prompt'; prompt: ActionPillPrompt }
  | { kind: 'open-only'; text?: string; expired?: true }

export type ActionPillQuestionAnswer = { questionId: string; choiceIds: string[]; text?: string }

/** An access request's two answers, as an approval's choice ids. */
export const ACTION_PILL_ACCESS_GRANT = 'granted'
export const ACTION_PILL_ACCESS_DECLINE = 'declined'

export type ActionPillAnswer = { id: string; key: string } & (
  | { kind: 'choice'; choiceId: string }
  | { kind: 'answers'; answers: ActionPillQuestionAnswer[] }
)

/** `gone`: it no longer waited, so it is done all the same. `changed`: it still waits, but not as
 *  shown, so the page reads it again. */
export type ActionPillAnswerResult = { ok: boolean; gone?: true; changed?: true }

/** Leaves an item without answering it; `key` names the prompt as shown, when one was. */
export type ActionPillDismissRequest = { id: string; key?: string }

export const ACTION_PILL_STATE_CHANNEL = 'actionPill:state'
