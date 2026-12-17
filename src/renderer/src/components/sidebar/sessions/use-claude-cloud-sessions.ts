import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClaudeCloudSessionList } from '../../../../../shared/claude-desktop/claude-desktop-session-types'

export type CloudSessionsState = { status: 'idle' } | { status: 'loading' } | ClaudeCloudSessionList

/** One profile's cloud sessions, read when `active` turns on; `load` reads again (fresh). */
export function useClaudeCloudSessions(
  profileId: string,
  active: boolean
): { state: CloudSessionsState; load: (options?: { trust?: boolean }) => void } {
  const [state, setState] = useState<CloudSessionsState>({ status: 'idle' })
  const request = useRef(0)
  const read = useCallback(
    (options: { trust?: boolean; fresh?: boolean }) => {
      const api = window.api?.sessionLinks
      if (!api) {
        return
      }
      const id = ++request.current
      setState({ status: 'loading' })
      void api
        .listClaudeCloudSessions({ profileId, ...options })
        .catch((error: unknown): ClaudeCloudSessionList => ({
          status: 'error',
          message: error instanceof Error ? error.message : String(error)
        }))
        .then((list) => {
          if (id === request.current) {
            setState(list)
          }
        })
    },
    [profileId]
  )
  useEffect(() => {
    if (active) {
      read({})
    }
  }, [active, read])
  const load = useCallback(
    (options: { trust?: boolean } = {}) => read({ ...options, fresh: true }),
    [read]
  )
  return { state, load }
}
