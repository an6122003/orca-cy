// Where clicks pass through the pill window's empty parts, main follows the pointer itself and lets the
// window take clicks only over the drawn shape. The page can't be the one to tell: macOS forwards the
// pointer's moves to a window that ignores the mouse only while it is the key window, which the
// collapsed pill never is.
import { distanceToRect, type PillPoint, type PillRect } from './action-pill-placement'

// Near the frame the pointer is read every other frame or so, so the pill takes a click as soon as it
// is under the pointer; farther off, a few times a second is enough to see it coming.
const NEAR_POLL_MS = 32
const FAR_POLL_MS = 150
const NEAR_DISTANCE = 240
// A little slop keeps the shape's rounded edge from flickering between taking clicks and not.
const SLOP = 2

/** Screen coordinates: the pointer, the window's frame, and the drawn shape, if anything is drawn. */
export type PointerWatchRead = {
  pointer: PillPoint
  frame: PillRect
  shape: PillRect | null
}

export function pointerOverShape({ pointer, shape }: PointerWatchRead): boolean {
  return (
    shape !== null &&
    pointer.x >= shape.x - SLOP &&
    pointer.x <= shape.x + shape.width + SLOP &&
    pointer.y >= shape.y - SLOP &&
    pointer.y <= shape.y + shape.height + SLOP
  )
}

export function nextPointerRead({ pointer, frame }: PointerWatchRead): number {
  return distanceToRect(pointer, frame) <= NEAR_DISTANCE ? NEAR_POLL_MS : FAR_POLL_MS
}

/** Reads where the pointer is from `start` to `stop`, sooner the closer it gets. Finding nothing shown
 *  only slows it: hiding Orca hides the pill too, and nothing says when macOS shows it again, so a
 *  watch that stopped there would leave a pill that takes no clicks. */
export class ActionPillPointerWatch {
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(
    private readonly read: () => PointerWatchRead | null,
    private readonly onOver: (over: boolean) => void
  ) {}

  start(): void {
    if (this.timer === null) {
      this.tick()
    }
  }

  stop(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  private readonly tick = (): void => {
    this.timer = null
    const read = this.read()
    this.onOver(read !== null && pointerOverShape(read))
    this.timer = setTimeout(this.tick, read ? nextPointerRead(read) : FAR_POLL_MS)
  }
}
