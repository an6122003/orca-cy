import { describe, expect, it } from 'vitest'
import {
  NO_SAVED_PILL_POSITIONS,
  PANEL_SIZE,
  PILL_SIZE,
  defaultPillPosition,
  panelBounds,
  readSavedPillPositions,
  resolvePillPosition,
  settlePillDrop,
  type PillDisplay,
  type PillRect
} from './action-pill-placement'

const primary: PillDisplay = {
  id: 1,
  bounds: { x: 0, y: 0, width: 1440, height: 900 },
  workArea: { x: 0, y: 25, width: 1440, height: 875 }
}
const side: PillDisplay = {
  id: 2,
  bounds: { x: 1440, y: 0, width: 1920, height: 1080 },
  workArea: { x: 1440, y: 0, width: 1920, height: 1040 }
}

function inside(rect: PillRect, area: PillRect): boolean {
  return (
    rect.x >= area.x &&
    rect.y >= area.y &&
    rect.x + rect.width <= area.x + area.width &&
    rect.y + rect.height <= area.y + area.height
  )
}

describe('action pill placement', () => {
  it('starts at the top centre just under the menu bar', () => {
    const point = defaultPillPosition(primary)
    expect(point.x + PILL_SIZE.width / 2).toBe(720)
    expect(point.y).toBeGreaterThanOrEqual(primary.workArea.y)
    expect(point.y).toBeLessThan(primary.workArea.y + 20)
    expect(resolvePillPosition(NO_SAVED_PILL_POSITIONS, [primary], primary)).toEqual(point)
  })

  it('keeps a dropped pill wholly on the display it was dropped on, tucked against the edge', () => {
    const settled = settlePillDrop(NO_SAVED_PILL_POSITIONS, { x: 3300, y: -40 }, [primary, side])
    expect(inside({ ...settled.point, ...PILL_SIZE }, side.bounds)).toBe(true)
    expect(settled.point).toEqual({ x: 3360 - PILL_SIZE.width, y: 0 })
    expect(settled.saved.displayId).toBe(2)
  })

  it('remembers a spot per display and returns to it while that display is connected', () => {
    const onSide = settlePillDrop(NO_SAVED_PILL_POSITIONS, { x: 2000, y: 500 }, [primary, side])
    const onPrimary = settlePillDrop(onSide.saved, { x: 40, y: 700 }, [primary, side])
    expect(resolvePillPosition(onPrimary.saved, [primary, side], primary)).toEqual({
      x: 40,
      y: 700
    })
    const backOnSide = { ...onPrimary.saved, displayId: 2 }
    expect(resolvePillPosition(backOnSide, [primary, side], primary)).toEqual({ x: 2000, y: 500 })
  })

  it('falls back when the saved spot is no longer on any screen', () => {
    const onSide = settlePillDrop(NO_SAVED_PILL_POSITIONS, { x: 2000, y: 500 }, [primary, side])
    expect(resolvePillPosition(onSide.saved, [primary], primary)).toEqual(
      defaultPillPosition(primary)
    )
    const shrunk: PillDisplay = { ...side, bounds: { ...side.bounds, width: 400, height: 300 } }
    expect(resolvePillPosition(onSide.saved, [primary, shrunk], primary)).toEqual(
      defaultPillPosition(primary)
    )
  })

  it('opens the panel on the pill display work area even from a corner', () => {
    const corner = { x: 1440 - PILL_SIZE.width, y: 900 - PILL_SIZE.height }
    const rect = panelBounds(corner, primary)
    expect(rect.width).toBe(PANEL_SIZE.width)
    expect(inside(rect, primary.workArea)).toBe(true)
  })

  it('reads only well-formed saved positions', () => {
    expect(readSavedPillPositions('nope')).toEqual(NO_SAVED_PILL_POSITIONS)
    expect(
      readSavedPillPositions({
        displayId: 2,
        byDisplay: { '2': { x: 10.4, y: 20 }, bad: { x: 1, y: 1 }, '3': { x: 'a', y: 1 } }
      })
    ).toEqual({ displayId: 2, byDisplay: { '2': { x: 10, y: 20 } } })
    expect(readSavedPillPositions({ displayId: 1.5, byDisplay: [] }).displayId).toBeNull()
  })
})
