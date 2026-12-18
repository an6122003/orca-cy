// Where the pill sits: under the menu bar at the top centre by default, or where the person last
// dragged it on that display. A spot that no longer fits on any connected display falls back.

export type PillRect = { x: number; y: number; width: number; height: number }
export type PillPoint = { x: number; y: number }
export type PillDisplay = { id: number; bounds: PillRect; workArea: PillRect }

/** Per display, the pill's top-left relative to that display's origin, and the display it was last on. */
export type SavedPillPositions = {
  displayId: number | null
  byDisplay: Record<string, PillPoint>
}

export const PILL_SIZE = { width: 180, height: 36 }
export const PANEL_SIZE = { width: 360, height: 420 }
const TOP_GAP = 6
const MAX_SAVED_DISPLAYS = 16

export const NO_SAVED_PILL_POSITIONS: SavedPillPositions = { displayId: null, byDisplay: {} }

function fitsInside(rect: PillRect, area: PillRect): boolean {
  return (
    rect.x >= area.x &&
    rect.y >= area.y &&
    rect.x + rect.width <= area.x + area.width &&
    rect.y + rect.height <= area.y + area.height
  )
}

export function defaultPillPosition(display: PillDisplay): PillPoint {
  const { workArea } = display
  return {
    x: Math.round(workArea.x + (workArea.width - PILL_SIZE.width) / 2),
    y: Math.round(workArea.y + TOP_GAP)
  }
}

/** The saved spot on the display the pill was last on, else on the primary, else the primary's default. */
export function resolvePillPosition(
  saved: SavedPillPositions,
  displays: readonly PillDisplay[],
  primary: PillDisplay
): PillPoint {
  const last = displays.find((candidate) => candidate.id === saved.displayId)
  for (const display of last ? [last, primary] : [primary]) {
    const offset = saved.byDisplay[String(display.id)]
    const point = offset && { x: display.bounds.x + offset.x, y: display.bounds.y + offset.y }
    if (point && fitsInside({ ...point, ...PILL_SIZE }, display.bounds)) {
      return point
    }
  }
  return defaultPillPosition(primary)
}

function distanceToRect(point: PillPoint, rect: PillRect): number {
  const dx = Math.max(rect.x - point.x, 0, point.x - (rect.x + rect.width))
  const dy = Math.max(rect.y - point.y, 0, point.y - (rect.y + rect.height))
  return Math.hypot(dx, dy)
}

export function displayNearest(
  point: PillPoint,
  displays: readonly PillDisplay[]
): PillDisplay | null {
  let nearest: PillDisplay | null = null
  let best = Number.POSITIVE_INFINITY
  for (const display of displays) {
    const distance = distanceToRect(point, display.bounds)
    if (distance < best) {
      best = distance
      nearest = display
    }
  }
  return nearest
}

/** Keeps the whole rect on the area, so a pill dragged past an edge stays tucked against it. */
export function clampRect(rect: PillRect, area: PillRect): PillRect {
  const width = Math.min(rect.width, area.width)
  const height = Math.min(rect.height, area.height)
  return {
    x: Math.round(Math.min(Math.max(rect.x, area.x), area.x + area.width - width)),
    y: Math.round(Math.min(Math.max(rect.y, area.y), area.y + area.height - height)),
    width,
    height
  }
}

/** Where a dropped pill lands, and the saved spots with it recorded for its display. */
export function settlePillDrop(
  saved: SavedPillPositions,
  dropped: PillPoint,
  displays: readonly PillDisplay[]
): { point: PillPoint; saved: SavedPillPositions } {
  const center = { x: dropped.x + PILL_SIZE.width / 2, y: dropped.y + PILL_SIZE.height / 2 }
  const display = displayNearest(center, displays)
  if (!display) {
    return { point: dropped, saved }
  }
  const { x, y } = clampRect({ ...dropped, ...PILL_SIZE }, display.bounds)
  const key = String(display.id)
  const others = Object.entries(saved.byDisplay).filter(([id]) => id !== key)
  const byDisplay = Object.fromEntries([
    ...others.slice(-(MAX_SAVED_DISPLAYS - 1)),
    [key, { x: x - display.bounds.x, y: y - display.bounds.y }]
  ])
  return { point: { x, y }, saved: { displayId: display.id, byDisplay } }
}

/** The open panel hangs from the pill's top centre and stays on the pill's display. */
export function panelBounds(pill: PillPoint, display: PillDisplay): PillRect {
  const centerX = pill.x + PILL_SIZE.width / 2
  return clampRect(
    { x: centerX - PANEL_SIZE.width / 2, y: pill.y, ...PANEL_SIZE },
    display.workArea
  )
}

function isPoint(value: unknown): value is PillPoint {
  return (
    !!value &&
    typeof value === 'object' &&
    'x' in value &&
    'y' in value &&
    Number.isFinite(value.x) &&
    Number.isFinite(value.y)
  )
}

export function readSavedPillPositions(value: unknown): SavedPillPositions {
  if (!value || typeof value !== 'object') {
    return NO_SAVED_PILL_POSITIONS
  }
  const displayId = 'displayId' in value ? value.displayId : null
  const raw = 'byDisplay' in value ? value.byDisplay : null
  const byDisplay: Record<string, PillPoint> = {}
  if (raw && typeof raw === 'object') {
    for (const [key, point] of Object.entries(raw).slice(-MAX_SAVED_DISPLAYS)) {
      if (/^-?\d{1,20}$/.test(key) && isPoint(point)) {
        byDisplay[key] = { x: Math.round(point.x), y: Math.round(point.y) }
      }
    }
  }
  return {
    displayId: typeof displayId === 'number' && Number.isSafeInteger(displayId) ? displayId : null,
    byDisplay
  }
}
