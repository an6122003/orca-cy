import { describe, expect, it } from 'vitest'
import { actionPillFrame, pillEdge } from './action-pill-frame'
import { defaultPillPosition, PILL_SIZE, type PillDisplay } from './action-pill-placement'

const primary: PillDisplay = {
  id: 1,
  bounds: { x: 0, y: 0, width: 1440, height: 900 },
  workArea: { x: 0, y: 25, width: 1440, height: 875 }
}

const shared = { open: false, passThrough: true }

describe('action pill frame', () => {
  it('holds the pill and its whole panel at the top centre, reaching up to the screen edge', () => {
    const frame = actionPillFrame(defaultPillPosition(primary), primary, shared)
    expect(frame.bounds).toEqual({ x: 512, y: 0, width: 416, height: 579 })
    expect(frame.layout).toEqual({
      width: 416,
      height: 579,
      pill: { x: 118, y: 31, ...PILL_SIZE },
      panel: { x: 28, width: 360, anchor: 31, maxHeight: 520, grows: 'down' },
      edge: 'top'
    })
  })

  it('opens upward from a pill docked at the bottom and reaches down to that edge', () => {
    const frame = actionPillFrame({ x: 630, y: 858 }, primary, shared)
    expect(frame.bounds).toEqual({ x: 512, y: 346, width: 416, height: 554 })
    expect(frame.layout.pill.y).toBe(512)
    expect(frame.layout.panel).toEqual({
      x: 28,
      width: 360,
      anchor: 548,
      maxHeight: 520,
      grows: 'up'
    })
    expect(frame.layout.edge).toBe('bottom')
  })

  it('keeps the panel on the work area beside a pill docked at the side', () => {
    const frame = actionPillFrame({ x: 4, y: 400 }, primary, shared)
    expect(frame.layout.edge).toBe('left')
    expect(frame.bounds.x).toBe(0)
    expect(frame.layout.panel.x + frame.bounds.x).toBe(8)
    expect(frame.layout.panel.maxHeight).toBe(492)
  })

  it('hugs the pill until the panel opens where clicks cannot pass through', () => {
    const point = defaultPillPosition(primary)
    const closed = actionPillFrame(point, primary, { open: false, passThrough: false })
    expect(closed.bounds).toEqual({ x: 628, y: 29, width: 184, height: 40 })
    expect(closed.layout.pill).toEqual({ x: 2, y: 2, ...PILL_SIZE })
    const open = actionPillFrame(point, primary, { open: true, passThrough: false })
    expect(open.bounds).toEqual({ x: 538, y: 29, width: 364, height: 524 })
  })

  it('docks only near an edge', () => {
    const area = primary.workArea
    expect(pillEdge({ x: 600, y: 300, ...PILL_SIZE }, area)).toBeNull()
    expect(pillEdge({ x: 1440 - 190, y: 300, ...PILL_SIZE }, area)).toBe('right')
    expect(pillEdge({ x: 0, y: 25, ...PILL_SIZE }, area)).toBe('top')
  })
})
