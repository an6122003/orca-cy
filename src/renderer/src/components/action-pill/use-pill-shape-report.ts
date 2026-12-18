import { useEffect, useRef } from 'react'
import type { ActionPillApi } from '../../../../preload/api/window-ui/action-pill-api'
import type { ActionPillShape } from '../../../../shared/action-pill/action-pill-types'

function shapeKey(shape: ActionPillShape | null): string {
  return shape ? `${shape.layoutId}:${shape.x}:${shape.y}:${shape.width}:${shape.height}` : 'none'
}

/** Tells main where the shape is headed, the one part of the window that takes clicks. Main follows the
 *  pointer itself, so the window's empty transparent parts never block what is under them. */
export function usePillShapeReport(
  api: Pick<ActionPillApi, 'setShape'> | undefined,
  shape: ActionPillShape | null
): void {
  const sent = useRef<string | null>(null)
  useEffect(() => {
    const key = shapeKey(shape)
    if (!api || key === sent.current) {
      return
    }
    sent.current = key
    void api.setShape(shape).catch(() => undefined)
  }, [api, shape])
}
