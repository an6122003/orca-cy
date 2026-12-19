import type {
  ActionPillAnswer,
  ActionPillAnswerResult,
  ActionPillDetail,
  ActionPillDismissRequest,
  ActionPillItem,
  ActionPillShape,
  ActionPillState
} from '../../../shared/action-pill/action-pill-types'

/** The private action pill's own window; main answers only that window. */
export type ActionPillApi = {
  getState: () => Promise<ActionPillState>
  onState: (callback: (state: ActionPillState) => void) => () => void
  expand: () => Promise<void>
  collapse: () => Promise<void>
  list: () => Promise<ActionPillItem[]>
  detail: (id: string) => Promise<ActionPillDetail | null>
  answer: (answer: ActionPillAnswer) => Promise<ActionPillAnswerResult>
  /** Leaves an item without answering it: Orca's own Cancel, Skip or Decline, else a hide here. */
  dismiss: (request: ActionPillDismissRequest) => Promise<ActionPillAnswerResult>
  open: (id: string) => Promise<void>
  dragStart: () => Promise<void>
  dragMove: (dx: number, dy: number) => Promise<void>
  dragEnd: () => Promise<void>
  /** Where the pill or panel is drawn, null when nothing is; elsewhere clicks pass to what is below. */
  setShape: (shape: ActionPillShape | null) => Promise<void>
}
