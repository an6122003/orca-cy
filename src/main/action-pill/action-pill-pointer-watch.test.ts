import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ActionPillPointerWatch,
  nextPointerRead,
  pointerOverShape,
  type PointerWatchRead
} from './action-pill-pointer-watch'

const frame = { x: 100, y: 0, width: 400, height: 600 }
const shape = { x: 210, y: 6, width: 180, height: 36 }

function at(x: number, y: number, drawn = shape): PointerWatchRead {
  return { pointer: { x, y }, frame, shape: drawn }
}

describe('pointerOverShape', () => {
  it('takes clicks over the shape and its slop only', () => {
    expect(pointerOverShape(at(300, 20))).toBe(true)
    expect(pointerOverShape(at(208, 20))).toBe(true)
    expect(pointerOverShape(at(205, 20))).toBe(false)
    expect(pointerOverShape(at(300, 100))).toBe(false)
    expect(pointerOverShape({ pointer: { x: 300, y: 20 }, frame, shape: null })).toBe(false)
  })
})

describe('nextPointerRead', () => {
  it('reads sooner near the frame than far from it', () => {
    expect(nextPointerRead(at(300, 300))).toBe(32)
    expect(nextPointerRead(at(700, 300))).toBe(32)
    expect(nextPointerRead(at(1200, 300))).toBe(150)
  })
})

describe('ActionPillPointerWatch', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('follows the pointer again once the window is back after it was hidden', () => {
    const reads: (PointerWatchRead | null)[] = [at(300, 20), null, null]
    const over: boolean[] = []
    const watch = new ActionPillPointerWatch(
      () => (reads.length > 0 ? (reads.shift() ?? null) : at(300, 20)),
      (value) => over.push(value)
    )
    watch.start()
    watch.start()
    expect(over).toEqual([true])
    vi.advanceTimersByTime(32)
    expect(over).toEqual([true, false])
    vi.advanceTimersByTime(150)
    expect(over).toEqual([true, false, false])
    vi.advanceTimersByTime(150)
    expect(over).toEqual([true, false, false, true])
    watch.stop()
  })

  it('stops reading when stopped', () => {
    const read = vi.fn(() => at(300, 20))
    const watch = new ActionPillPointerWatch(read, () => undefined)
    watch.start()
    watch.stop()
    vi.advanceTimersByTime(1000)
    expect(read).toHaveBeenCalledTimes(1)
  })
})
