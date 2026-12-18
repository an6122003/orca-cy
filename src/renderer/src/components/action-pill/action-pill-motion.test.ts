import { describe, expect, it } from 'vitest'
import type {
  ActionPillLayout,
  ActionPillState
} from '../../../../shared/action-pill/action-pill-types'
import {
  NO_PILL_STAGE,
  foldedStage,
  pillShapeRect,
  settledStage,
  stageFor,
  withLeavingRow,
  type PillStage
} from './action-pill-motion'

function layout(overrides: Partial<ActionPillLayout> = {}): ActionPillLayout {
  return {
    id: 1,
    width: 416,
    height: 579,
    pill: { x: 118, y: 31, width: 180, height: 36 },
    panel: { x: 28, width: 360, anchor: 31, maxHeight: 520, grows: 'down' },
    edge: 'top',
    ...overrides
  }
}

function state(count: number, expanded = false, at: ActionPillLayout | null = layout()) {
  const next: ActionPillState = { count, expanded, layout: at }
  return next
}

function stage(overrides: Partial<PillStage>): PillStage {
  return { ...NO_PILL_STAGE, ...overrides }
}

describe('pillShapeRect', () => {
  it('grows the panel down from the pill top, clamped to its height range', () => {
    expect(pillShapeRect(layout(), 'panel', 230.2, false)).toEqual({
      x: 28,
      y: 31,
      width: 360,
      height: 231
    })
    expect(pillShapeRect(layout(), 'panel', 9000, false).height).toBe(520)
    expect(pillShapeRect(layout(), 'panel', 0, false).height).toBe(44)
  })

  it('grows the panel up from the pill bottom when the pill sits low', () => {
    const low = layout({ panel: { x: 28, width: 360, anchor: 548, maxHeight: 520, grows: 'up' } })
    expect(pillShapeRect(low, 'panel', 200, false)).toEqual({
      x: 28,
      y: 348,
      width: 360,
      height: 200
    })
  })

  it('hides past the edge the pill sits on', () => {
    expect(pillShapeRect(layout(), 'hidden', 0, false)).toEqual({
      x: 154,
      y: -36,
      width: 108,
      height: 36
    })
    expect(pillShapeRect(layout({ edge: 'bottom' }), 'hidden', 0, false).y).toBe(579)
    expect(pillShapeRect(layout({ edge: 'left' }), 'hidden', 0, false).x).toBe(-180)
    expect(pillShapeRect(layout({ edge: 'right' }), 'hidden', 0, false).x).toBe(416)
    expect(pillShapeRect(layout({ edge: null }), 'hidden', 0, false)).toEqual({
      x: 136,
      y: 34.6,
      width: 144,
      height: 28.8
    })
  })

  it('only fades with reduced motion', () => {
    expect(pillShapeRect(layout(), 'hidden', 0, true)).toEqual(layout().pill)
  })
})

describe('stageFor', () => {
  it('places a new pill offstage first, then settles it without rolling the count', () => {
    const { stage: first, settle } = stageFor(NO_PILL_STAGE, state(2))
    expect(first).toMatchObject({ phase: 'hidden', instant: true, count: 2, previousCount: 2 })
    expect(settle).toBe('pill')
  })

  it('animates opening in place when the frame stays, mounting a fresh sheet', () => {
    const shown = stage({
      layout: layout(),
      phase: 'pill',
      instant: false,
      count: 2,
      previousCount: 2
    })
    expect(stageFor(shown, state(2, true))).toEqual({
      stage: { ...shown, phase: 'panel', sheet: true, opened: 1 },
      settle: null
    })
  })

  it('keeps the sheet while the panel folds away, and reuses it when reopened meanwhile', () => {
    const open = stage({ layout: layout(), phase: 'panel', sheet: true, opened: 1, count: 1 })
    const closing = stageFor(open, state(1)).stage
    expect(closing).toMatchObject({ phase: 'pill', sheet: true, opened: 1 })
    expect(stageFor(closing, state(1, true)).stage).toMatchObject({ sheet: true, opened: 1 })
    const folded = foldedStage(closing)
    expect(folded.sheet).toBe(false)
    expect(stageFor(folded, state(1, true)).stage.opened).toBe(2)
  })

  it('jumps to a moved frame in the current phase before animating', () => {
    const shown = stage({ layout: layout(), phase: 'pill', count: 1, previousCount: 1 })
    const moved = layout({ id: 2, pill: { x: 2, y: 2, width: 180, height: 36 } })
    const { stage: first, settle } = stageFor(shown, state(1, true, moved))
    expect(first).toMatchObject({ phase: 'pill', instant: true, layout: moved, sheet: false })
    expect(settle).toBe('panel')
    expect(settledStage(first, 'panel')).toMatchObject({
      phase: 'panel',
      instant: false,
      sheet: true
    })
  })

  it('rolls and pulses when more waits, and keeps the count through the exit', () => {
    const shown = stage({ layout: layout(), phase: 'pill', count: 1, previousCount: 1 })
    const more = stageFor(shown, state(3)).stage
    expect(more).toMatchObject({ count: 3, previousCount: 1, pulse: 1 })
    const fewer = stageFor(more, state(2)).stage
    expect(fewer).toMatchObject({ count: 2, previousCount: 3, pulse: 1 })
    expect(stageFor(fewer, state(0)).stage).toMatchObject({ phase: 'hidden', count: 2 })
  })
})

describe('withLeavingRow', () => {
  const a = { id: 'a' }
  const b = { id: 'b' }
  const c = { id: 'c' }

  it('keeps a leaving row where it was, listed again or not', () => {
    expect(withLeavingRow([a, c], { item: b, index: 1 })).toEqual([a, b, c])
    expect(withLeavingRow([a, b, c], { item: b, index: 1 })).toEqual([a, b, c])
    expect(withLeavingRow([a], { item: b, index: 5 })).toEqual([a, b])
    expect(withLeavingRow([a, c], null)).toEqual([a, c])
  })
})
