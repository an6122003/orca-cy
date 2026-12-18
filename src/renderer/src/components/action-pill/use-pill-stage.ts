import { useCallback, useEffect, useRef, useState } from 'react'
import type { ActionPillApi } from '../../../../preload/api/window-ui/action-pill-api'
import type { ActionPillState } from '../../../../shared/action-pill/action-pill-types'
import {
  NO_PILL_STAGE,
  foldedStage,
  settledStage,
  stageFor,
  type PillStage
} from './action-pill-motion'

// Long enough for the panel to fold back into the pill before its content goes.
const SHEET_LINGER_MS = 320

/** Follows main's state, staging each change so the shape always animates from where it last drew. */
export function usePillStage(
  api: Pick<ActionPillApi, 'getState' | 'onState'> | undefined
): PillStage {
  const [stage, setStage] = useState<PillStage>(NO_PILL_STAGE)
  const latest = useRef(NO_PILL_STAGE)
  const commit = useCallback((next: PillStage): void => {
    latest.current = next
    setStage(next)
  }, [])

  useEffect(() => {
    if (!api) {
      return
    }
    let frame: number | null = null
    let heard = false
    let disposed = false
    const apply = (state: ActionPillState): void => {
      if (frame !== null) {
        cancelAnimationFrame(frame)
        frame = null
      }
      const { stage: next, settle } = stageFor(latest.current, state)
      commit(next)
      if (settle === null) {
        return
      }
      // Two frames, so where it starts has painted before the move away from it begins.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          frame = null
          commit(settledStage(latest.current, settle))
        })
      })
    }
    const off = api.onState((state) => {
      heard = true
      apply(state)
    })
    void api
      .getState()
      .then((state) => {
        // A pushed state is newer than this first read.
        if (!disposed && !heard) {
          apply(state)
        }
      })
      .catch(() => undefined)
    return () => {
      disposed = true
      off()
      if (frame !== null) {
        cancelAnimationFrame(frame)
      }
    }
  }, [api, commit])

  const folding = stage.sheet && stage.phase !== 'panel'
  useEffect(() => {
    if (!folding) {
      return
    }
    const timer = setTimeout(() => commit(foldedStage(latest.current)), SHEET_LINGER_MS)
    return () => clearTimeout(timer)
  }, [folding, commit])

  return stage
}
