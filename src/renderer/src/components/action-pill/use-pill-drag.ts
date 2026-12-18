import { useCallback, useRef } from 'react'
import type { ActionPillApi } from '../../../../preload/api/window-ui/action-pill-api'

/** How far the pointer moves before a press turns from a click into a drag. */
const DRAG_THRESHOLD_PX = 3

type DragGesture = {
  pointerId: number
  startX: number
  startY: number
  dragging: boolean
  pending: { dx: number; dy: number } | null
  frame: number | null
}

type PillDragHandlers = {
  onPointerDown: (event: React.PointerEvent<HTMLElement>) => void
  onPointerMove: (event: React.PointerEvent<HTMLElement>) => void
  onPointerUp: (event: React.PointerEvent<HTMLElement>) => void
  onPointerCancel: (event: React.PointerEvent<HTMLElement>) => void
}

/** One press on the pill is either a click (open it) or a drag (move the window), never both. */
export function usePillDrag(
  api: Pick<ActionPillApi, 'dragStart' | 'dragMove' | 'dragEnd'>,
  onClick: () => void
): PillDragHandlers {
  const gesture = useRef<DragGesture | null>(null)
  // Why a chain: main moves the window from each call's delta, so calls must land in order.
  const queue = useRef<Promise<void>>(Promise.resolve())

  const send = useCallback((call: () => Promise<void>): void => {
    queue.current = queue.current.then(call).catch(() => undefined)
  }, [])

  const flush = useCallback(
    (current: DragGesture): void => {
      current.frame = null
      const delta = current.pending
      current.pending = null
      if (delta) {
        send(() => api.dragMove(delta.dx, delta.dy))
      }
    },
    [api, send]
  )

  const finish = useCallback(
    (event: React.PointerEvent<HTMLElement>, clicked: boolean): void => {
      const current = gesture.current
      if (!current || current.pointerId !== event.pointerId) {
        return
      }
      gesture.current = null
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      if (current.frame !== null) {
        cancelAnimationFrame(current.frame)
      }
      if (current.dragging) {
        flush(current)
        send(() => api.dragEnd())
      } else if (clicked) {
        onClick()
      }
    },
    [api, flush, onClick, send]
  )

  return {
    onPointerDown: (event) => {
      if (event.button !== 0 || gesture.current) {
        return
      }
      event.currentTarget.setPointerCapture(event.pointerId)
      gesture.current = {
        pointerId: event.pointerId,
        startX: event.screenX,
        startY: event.screenY,
        dragging: false,
        pending: null,
        frame: null
      }
    },
    onPointerMove: (event) => {
      const current = gesture.current
      if (!current || current.pointerId !== event.pointerId) {
        return
      }
      // Screen coordinates, because the window itself moves under the pointer while dragging.
      const dx = event.screenX - current.startX
      const dy = event.screenY - current.startY
      if (!current.dragging) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) {
          return
        }
        current.dragging = true
        send(() => api.dragStart())
      }
      current.pending = { dx, dy }
      if (current.frame === null) {
        current.frame = requestAnimationFrame(() => flush(current))
      }
    },
    onPointerUp: (event) => finish(event, true),
    onPointerCancel: (event) => finish(event, false)
  }
}
