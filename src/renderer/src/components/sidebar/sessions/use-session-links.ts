import { useCallback, useEffect, useState } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import {
  EMPTY_CLAUDE_DESKTOP_INDEX,
  type ClaudeDesktopIndex
} from '../../../../../shared/claude-desktop/claude-desktop-session-types'

const REFRESH_MS = 10_000

export type SessionLinks = {
  desktop: ClaudeDesktopIndex
  /** Bot id → session ids the bot was given, from each bot's memory/sessions.md. */
  botSessions: Record<string, string[]>
  /** Bot id → folders whose sessions are all the bot's (home expanded). */
  botFolders: Record<string, string[]>
  refresh: () => void
}

/** Claude Desktop's sidebar state and the bots' attached sessions, refreshed while the window is
 *  visible (slower while it is in the background). */
export function useSessionLinks(): SessionLinks {
  const [desktop, setDesktop] = useState<ClaudeDesktopIndex>(EMPTY_CLAUDE_DESKTOP_INDEX)
  const [botSessions, setBotSessions] = useState<Record<string, string[]>>({})
  const [botFolders, setBotFolders] = useState<Record<string, string[]>>({})
  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => setTick((value) => value + 1), [])

  useEffect(() => {
    let cancelled = false
    const api = window.api.sessionLinks
    void Promise.all([
      api.getClaudeDesktopIndex().catch(() => EMPTY_CLAUDE_DESKTOP_INDEX),
      api.listBotSessions().catch(() => ({})),
      api.listBotFolders().catch(() => ({}))
    ]).then(([nextDesktop, nextBots, nextFolders]) => {
      if (!cancelled) {
        setDesktop(nextDesktop)
        setBotSessions(nextBots)
        setBotFolders(nextFolders)
      }
    })
    return () => {
      cancelled = true
    }
  }, [tick])

  useEffect(
    () =>
      installWindowVisibilityInterval({
        run: refresh,
        intervalMs: REFRESH_MS,
        slowWhileUnfocused: true
      }),
    [refresh]
  )

  return { desktop, botSessions, botFolders, refresh }
}
