// Where the pill's shape draws in each phase, and the stage the page shows for each state main sends.
// Pure, so the motion's geometry is tested without a window.
import type {
  ActionPillLayout,
  ActionPillRect,
  ActionPillState
} from '../../../../shared/action-pill/action-pill-types'

export type PillPhase = 'hidden' | 'pill' | 'panel'

/** The panel never draws shorter than its header. */
const PANEL_MIN_HEIGHT = 44
export const PANEL_RADIUS = 16
// How wide the pill starts as it grows out of the screen edge, against its full width.
const ENTRY_WIDTH = 0.6
// How small a pill away from any edge starts as it pops in.
const ENTRY_SCALE = 0.8

function panelHeight(layout: ActionPillLayout, contentHeight: number): number {
  return Math.min(layout.panel.maxHeight, Math.max(PANEL_MIN_HEIGHT, Math.ceil(contentHeight)))
}

/** Just past the edge the pill sits against, so it slides out of the screen's edge and back into it. */
function hiddenRect(layout: ActionPillLayout): ActionPillRect {
  const { pill } = layout
  const narrow = pill.width * ENTRY_WIDTH
  const centered = pill.x + (pill.width - narrow) / 2
  switch (layout.edge) {
    case 'top':
      return { x: centered, y: -pill.height, width: narrow, height: pill.height }
    case 'bottom':
      return { x: centered, y: layout.height, width: narrow, height: pill.height }
    case 'left':
      return { ...pill, x: -pill.width }
    case 'right':
      return { ...pill, x: layout.width }
    case null: {
      const width = pill.width * ENTRY_SCALE
      const height = pill.height * ENTRY_SCALE
      return {
        x: pill.x + (pill.width - width) / 2,
        y: pill.y + (pill.height - height) / 2,
        width,
        height
      }
    }
  }
}

/** The shape's rectangle in the window. With reduced motion, hidden is the pill itself, faded out. */
export function pillShapeRect(
  layout: ActionPillLayout,
  phase: PillPhase,
  contentHeight: number,
  reduced: boolean
): ActionPillRect {
  const { pill, panel } = layout
  if (phase === 'panel') {
    const height = panelHeight(layout, contentHeight)
    return {
      x: panel.x,
      y: panel.grows === 'down' ? panel.anchor : panel.anchor - height,
      width: panel.width,
      height
    }
  }
  return phase === 'pill' || reduced ? pill : hiddenRect(layout)
}

export type PillStage = {
  layout: ActionPillLayout | null
  phase: PillPhase
  /** Drawn without animating: the window just moved, or the pill is about to come in. */
  instant: boolean
  /** What the pill says; kept through the exit, when main's count is already zero. */
  count: number
  /** The count before the last change, which rolls out as the new one rolls in. */
  previousCount: number
  /** Bumped when more starts waiting while the pill shows, for one glow. */
  pulse: number
  /** The panel's content is mounted: while it is open, and while it folds away after. */
  sheet: boolean
  /** Counts openings, so each one reads the list afresh. */
  opened: number
}

export const NO_PILL_STAGE: PillStage = {
  layout: null,
  phase: 'hidden',
  instant: true,
  count: 0,
  previousCount: 0,
  pulse: 0,
  sheet: false,
  opened: 0
}

function targetPhase(state: ActionPillState): PillPhase {
  if (state.count === 0 || !state.layout) {
    return 'hidden'
  }
  return state.expanded ? 'panel' : 'pill'
}

function withSheet(previous: PillStage, next: PillStage): PillStage {
  if (next.phase !== 'panel') {
    return next
  }
  return { ...next, sheet: true, opened: previous.sheet ? previous.opened : previous.opened + 1 }
}

/** The stage for a state from main. When the frame moved or the pill comes in from hidden, the first
 *  stage only places it where it starts; `settle` is the phase to animate to once that has painted. */
export function stageFor(
  current: PillStage,
  state: ActionPillState
): { stage: PillStage; settle: PillPhase | null } {
  const target = targetPhase(state)
  const count = state.count > 0 ? state.count : current.count
  const showing = current.phase !== 'hidden'
  const counts =
    count === current.count
      ? { count, previousCount: current.previousCount, pulse: current.pulse }
      : {
          count,
          previousCount: showing ? current.count : count,
          pulse: current.pulse + (showing && count > current.count ? 1 : 0)
        }
  const layout = state.layout ?? current.layout
  const base = { ...current, ...counts, layout }
  const moved = layout !== null && layout.id !== current.layout?.id
  const entering = !showing && target !== 'hidden'
  if (moved || entering) {
    return {
      stage: { ...base, phase: entering ? 'hidden' : current.phase, instant: true },
      settle: target
    }
  }
  return { stage: withSheet(current, { ...base, phase: target, instant: false }), settle: null }
}

/** Once its starting place has painted: animating to `phase`. */
export function settledStage(current: PillStage, phase: PillPhase): PillStage {
  return withSheet(current, { ...current, phase, instant: false })
}

/** The panel has folded away, so its content goes; reopened meanwhile, it stays. */
export function foldedStage(current: PillStage): PillStage {
  return current.phase === 'panel' ? current : { ...current, sheet: false }
}

/** The new list with a row still sliding out kept where it was, so the rest close up only after it. */
export function withLeavingRow<T extends { id: string }>(
  rows: readonly T[],
  leaving: { item: T; index: number } | null
): T[] {
  if (!leaving) {
    return [...rows]
  }
  const rest = rows.filter((row) => row.id !== leaving.item.id)
  const at = Math.min(Math.max(0, leaving.index), rest.length)
  return [...rest.slice(0, at), leaving.item, ...rest.slice(at)]
}
