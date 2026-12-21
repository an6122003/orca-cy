// The pill's window state: where it sits, the frame it draws in, which parts take clicks, and when it
// shows and hides. The page animates every change inside the frame; the frame moves only after a drag
// or a display change.
import type { BrowserWindow } from 'electron'
import { screen } from 'electron'
import { isWindowlessLaunch } from '../window/activation/foreground-activation-policy'
import {
  ACTION_PILL_STATE_CHANNEL,
  type ActionPillLayout,
  type ActionPillShape,
  type ActionPillState
} from '../../shared/action-pill/action-pill-types'
import {
  NO_SAVED_PILL_POSITIONS,
  PILL_SIZE,
  displayNearest,
  resolvePillPosition,
  settlePillDrop,
  type PillPoint,
  type PillRect,
  type SavedPillPositions
} from './action-pill-placement'
import { actionPillFrame } from './action-pill-frame'
import { ActionPillPointerWatch, type PointerWatchRead } from './action-pill-pointer-watch'
import {
  CAN_TOGGLE_FOCUSABLE,
  PASSES_CLICKS_THROUGH,
  connectedDisplays,
  createPillBrowserWindow,
  primaryDisplay
} from './action-pill-browser-window'
import type { ActionPillPositionStore } from './action-pill-position-store'

// Long enough for the page to slide the pill back into its edge before the window goes.
const HIDE_AFTER_MS = 320
// Where the frame fits the pill (no pass-through), it shrinks once the panel has folded back.
const SHRINK_AFTER_MS = 320

function sameRect(a: PillRect | null, b: PillRect): boolean {
  return !!a && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

export class ActionPillWindow {
  private window: BrowserWindow | null = null
  private saved: SavedPillPositions = NO_SAVED_PILL_POSITIONS
  private pill: PillPoint | null = null
  private bounds: PillRect | null = null
  private layout: ActionPillLayout | null = null
  private layoutId = 0
  private dragOrigin: PillPoint | null = null
  private expanded = false
  private count = 0
  private interactive = false
  private shape: ActionPillShape | null = null
  private hideTimer: ReturnType<typeof setTimeout> | null = null
  private shrinkTimer: ReturnType<typeof setTimeout> | null = null
  private readonly loaded: Promise<void>
  private readonly onDisplaysChanged = (): void => this.placeOnDisplays()
  private readonly pointer = new ActionPillPointerWatch(
    () => this.pointerRead(),
    (over) => this.takeClicks(over)
  )

  constructor(private readonly positions: ActionPillPositionStore) {
    this.loaded = positions.read().then((saved) => {
      this.saved = saved
    })
    screen.on('display-removed', this.onDisplaysChanged)
    screen.on('display-metrics-changed', this.onDisplaysChanged)
  }

  isExpanded(): boolean {
    return this.expanded
  }

  currentState(): ActionPillState {
    return { count: this.count, expanded: this.expanded, layout: this.layout }
  }

  async present(count: number): Promise<void> {
    await this.loaded
    this.count = count
    if (count === 0) {
      this.collapse()
      this.publish()
      this.hideSoon()
      return
    }
    this.clearTimer('hide')
    const window = this.ensureWindow()
    this.relayout()
    if (!window.isVisible() && !isWindowlessLaunch()) {
      // Never show(): the pill must not take focus or raise Orca when something new waits.
      window.showInactive()
    }
    this.pointer.start()
  }

  expand(): void {
    const window = this.live()
    if (!window || this.expanded || this.count === 0) {
      return
    }
    this.expanded = true
    this.clearTimer('shrink')
    this.relayout()
    if (CAN_TOGGLE_FOCUSABLE) {
      window.setFocusable(true)
    }
    // The person clicked it: take keys for Escape and a typed reply.
    window.focus()
  }

  collapse(): void {
    const window = this.live()
    if (!window || !this.expanded) {
      return
    }
    this.expanded = false
    if (CAN_TOGGLE_FOCUSABLE) {
      window.setFocusable(false)
    }
    this.publish()
    if (!PASSES_CLICKS_THROUGH) {
      this.clearTimer('shrink')
      this.shrinkTimer = setTimeout(() => {
        this.shrinkTimer = null
        this.relayout()
      }, SHRINK_AFTER_MS)
    }
  }

  /** Where the page draws now; only there does the window take clicks. */
  setShape(shape: ActionPillShape | null): void {
    this.shape = shape
  }

  dragStart(): void {
    this.dragOrigin = !this.expanded && this.bounds ? { x: this.bounds.x, y: this.bounds.y } : null
  }

  dragMove(dx: number, dy: number): void {
    const origin = this.dragOrigin
    const window = this.live()
    if (origin && window) {
      window.setPosition(Math.round(origin.x + dx), Math.round(origin.y + dy))
    }
  }

  dragEnd(): void {
    const window = this.live()
    const layout = this.layout
    if (!this.dragOrigin || !window || !layout) {
      this.dragOrigin = null
      return
    }
    this.dragOrigin = null
    const [x = 0, y = 0] = window.getPosition()
    const dropped = { x: x + layout.pill.x, y: y + layout.pill.y }
    const settled = settlePillDrop(this.saved, dropped, connectedDisplays())
    this.saved = settled.saved
    this.pill = settled.point
    // The window moved with the drag; place the frame for where the pill landed.
    this.bounds = null
    this.relayout()
    void this.positions.write(settled.saved).catch((error: unknown) => {
      console.warn('[action-pill] could not save where the pill sits', error)
    })
  }

  dispose(): void {
    screen.off('display-removed', this.onDisplaysChanged)
    screen.off('display-metrics-changed', this.onDisplaysChanged)
    this.clearTimer('hide')
    this.clearTimer('shrink')
    this.pointer.stop()
    const window = this.window
    this.window = null
    if (window && !window.isDestroyed()) {
      window.destroy()
    }
  }

  private live(): BrowserWindow | null {
    return this.window && !this.window.isDestroyed() ? this.window : null
  }

  /** The pointer and the drawn shape on screen, while the window shows and passes clicks through. */
  private pointerRead(): PointerWatchRead | null {
    const window = this.live()
    if (!window || !PASSES_CLICKS_THROUGH || !window.isVisible()) {
      return null
    }
    const frame = window.getBounds()
    // A shape drawn for an earlier frame is stale until the page draws for this one.
    const shape = this.layout && this.shape?.layoutId === this.layout.id ? this.shape : null
    return {
      pointer: screen.getCursorScreenPoint(),
      frame,
      shape: shape && {
        x: frame.x + shape.x,
        y: frame.y + shape.y,
        width: shape.width,
        height: shape.height
      }
    }
  }

  private takeClicks(over: boolean): void {
    const window = this.live()
    const next = over || this.dragOrigin !== null
    if (!window || !PASSES_CLICKS_THROUGH || next === this.interactive) {
      return
    }
    this.interactive = next
    window.setIgnoreMouseEvents(!next, next ? undefined : { forward: true })
  }

  private publish(): void {
    const contents = this.live()?.webContents
    if (contents && !contents.isDestroyed()) {
      contents.send(ACTION_PILL_STATE_CHANNEL, this.currentState())
    }
  }

  private clearTimer(which: 'hide' | 'shrink'): void {
    const timer = which === 'hide' ? this.hideTimer : this.shrinkTimer
    if (timer) {
      clearTimeout(timer)
    }
    if (which === 'hide') {
      this.hideTimer = null
    } else {
      this.shrinkTimer = null
    }
  }

  private hideSoon(): void {
    if (this.hideTimer || !this.live()?.isVisible()) {
      return
    }
    this.hideTimer = setTimeout(() => {
      this.hideTimer = null
      const window = this.live()
      if (window && this.count === 0) {
        // Why not on macOS: a panel shown inactive again after hide() can get no frames, so the pill
        // never draws. Transparent and passing clicks through, the empty window shows nothing.
        if (process.platform !== 'darwin') {
          window.hide()
        }
        this.pointer.stop()
        this.takeClicks(false)
      }
    }, HIDE_AFTER_MS)
  }

  /** Fits the frame to where the pill sits and tells the page; moves the window only when it changed. */
  private relayout(): void {
    const window = this.live()
    const pill = this.pill
    if (!window || !pill) {
      return
    }
    const center = { x: pill.x + PILL_SIZE.width / 2, y: pill.y + PILL_SIZE.height / 2 }
    const display = displayNearest(center, connectedDisplays())
    if (!display) {
      return
    }
    const frame = actionPillFrame(pill, display, {
      open: this.expanded || this.shrinkTimer !== null,
      passThrough: PASSES_CLICKS_THROUGH
    })
    if (!sameRect(this.bounds, frame.bounds)) {
      this.bounds = frame.bounds
      this.layoutId += 1
      window.setBounds(frame.bounds)
    }
    this.layout = { id: this.layoutId, ...frame.layout }
    this.publish()
  }

  private placeOnDisplays(): void {
    if (!this.live()) {
      return
    }
    this.collapse()
    this.pill = resolvePillPosition(this.saved, connectedDisplays(), primaryDisplay())
    this.relayout()
  }

  private ensureWindow(): BrowserWindow {
    const live = this.live()
    if (live) {
      return live
    }
    this.pill = resolvePillPosition(this.saved, connectedDisplays(), primaryDisplay())
    this.bounds = null
    this.interactive = false
    this.shape = null
    const window = createPillBrowserWindow({ ...this.pill, ...PILL_SIZE })
    window.on('blur', () => {
      // A click outside closes it, like Escape.
      this.collapse()
    })
    window.on('closed', () => {
      if (this.window === window) {
        this.window = null
        this.expanded = false
        this.layout = null
      }
    })
    window.webContents.on('did-finish-load', () => this.publish())
    this.window = window
    return window
  }
}
