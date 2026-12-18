// The pill window's frame: big enough for the pill and its fully opened panel, so opening and closing
// animate inside one window that never moves. Where the window passes clicks through its empty parts
// (macOS, Windows), the frame stays this size; elsewhere it fits the pill until the panel opens.
import type { ActionPillEdge, ActionPillLayout } from '../../shared/action-pill/action-pill-types'
import { PILL_SIZE, type PillDisplay, type PillPoint, type PillRect } from './action-pill-placement'

const PANEL_WIDTH = 360
const PANEL_MAX_HEIGHT = 520
// Room for the shape's shadow; with clicks passing through, the margin blocks nothing.
const SHADOW_MARGIN = 28
// Without pass-through every pixel of the window takes clicks, so it hugs the shape.
const TIGHT_MARGIN = 2
// A pill this close to a work-area edge is docked there and slides in from it.
const DOCK_DISTANCE = 24
// The panel keeps clear of the work area's edges.
const PANEL_INSET = 8

export type ActionPillFrame = {
  bounds: PillRect
  layout: Omit<ActionPillLayout, 'id'>
}

type PanelPlacement = ActionPillLayout['panel']

function right(rect: PillRect): number {
  return rect.x + rect.width
}

function bottom(rect: PillRect): number {
  return rect.y + rect.height
}

/** The work-area edge the pill sits against, the nearest when it is near two. */
export function pillEdge(pill: PillRect, area: PillRect): ActionPillEdge | null {
  const gaps: [ActionPillEdge, number][] = [
    ['top', pill.y - area.y],
    ['bottom', bottom(area) - bottom(pill)],
    ['left', pill.x - area.x],
    ['right', right(area) - right(pill)]
  ]
  let nearest: [ActionPillEdge, number] | null = null
  for (const gap of gaps) {
    if (gap[1] <= DOCK_DISTANCE && (!nearest || gap[1] < nearest[1])) {
      nearest = gap
    }
  }
  return nearest?.[0] ?? null
}

/** The panel opens from the pill's top edge downward in the upper half of the screen, else from its
 *  bottom edge upward; centred on the pill and kept on the work area. */
function panelPlacement(pill: PillRect, area: PillRect): PanelPlacement {
  const top = area.y + PANEL_INSET
  const floor = bottom(area) - PANEL_INSET
  const width = Math.max(PILL_SIZE.width, Math.min(PANEL_WIDTH, area.width - PANEL_INSET * 2))
  const centred = pill.x + pill.width / 2 - width / 2
  const x = Math.min(Math.max(centred, area.x + PANEL_INSET), right(area) - PANEL_INSET - width)
  const grows = pill.y + pill.height / 2 <= area.y + area.height / 2 ? 'down' : 'up'
  const anchor = grows === 'down' ? pill.y : bottom(pill)
  const room = grows === 'down' ? floor - anchor : anchor - top
  const maxHeight = Math.max(pill.height, Math.min(PANEL_MAX_HEIGHT, room))
  return { x: Math.round(x), width, anchor, maxHeight, grows }
}

function panelRect(panel: PanelPlacement): PillRect {
  const y = panel.grows === 'down' ? panel.anchor : panel.anchor - panel.maxHeight
  return { x: panel.x, y, width: panel.width, height: panel.maxHeight }
}

function union(a: PillRect, b: PillRect): PillRect {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return {
    x,
    y,
    width: Math.max(right(a), right(b)) - x,
    height: Math.max(bottom(a), bottom(b)) - y
  }
}

export function actionPillFrame(
  point: PillPoint,
  display: PillDisplay,
  options: { open: boolean; passThrough: boolean }
): ActionPillFrame {
  const pill = { ...point, ...PILL_SIZE }
  const edge = pillEdge(pill, display.workArea)
  const panel = panelPlacement(pill, display.workArea)
  const shape = options.passThrough || options.open ? union(pill, panelRect(panel)) : pill
  const margin = options.passThrough ? SHADOW_MARGIN : TIGHT_MARGIN
  const screen = display.bounds
  let left = shape.x - margin
  let top = shape.y - margin
  let farRight = right(shape) + margin
  let farBottom = bottom(shape) + margin
  // The docked edge is inside the window, so the pill slides in from the screen's edge itself.
  if (options.passThrough) {
    top = edge === 'top' ? Math.min(top, screen.y) : top
    farBottom = edge === 'bottom' ? Math.max(farBottom, bottom(screen)) : farBottom
    left = edge === 'left' ? Math.min(left, screen.x) : left
    farRight = edge === 'right' ? Math.max(farRight, right(screen)) : farRight
  }
  // Within its display: macOS draws a window that spans two displays on only one of them.
  left = Math.round(Math.max(left, screen.x))
  top = Math.round(Math.max(top, screen.y))
  farRight = Math.round(Math.min(farRight, right(screen)))
  farBottom = Math.round(Math.min(farBottom, bottom(screen)))
  return {
    bounds: { x: left, y: top, width: farRight - left, height: farBottom - top },
    layout: {
      width: farRight - left,
      height: farBottom - top,
      pill: { ...PILL_SIZE, x: pill.x - left, y: pill.y - top },
      panel: { ...panel, x: panel.x - left, anchor: panel.anchor - top },
      edge
    }
  }
}
