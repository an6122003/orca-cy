// Keeps a shown chat in step with its provider transcript while another app (Claude Desktop, a
// terminal) adds turns to the same session: the transcript file is watched, and each settled change
// asks for an at-rest import. With Orca's own child still up the chat can't import, and a send would
// continue the child's stale copy of the conversation: when the transcript grows while the chat's
// journal stands still, another app wrote it, so the idle child is stopped (owed work keeps it) and
// the import runs. That size is kept after the chat is hidden, so clicking it again tells whether
// another app wrote while it was hidden.

import { watch } from 'node:fs'
import { stat } from 'node:fs/promises'

/** Waits for a burst of transcript writes to settle before checking it once. */
export const AT_REST_HISTORY_FOLLOW_SETTLE_MS = 750
/** After stopping the child, when to check again so the import runs once the chat is at rest. */
const AFTER_RELEASE_MS = 1_500

type FollowState = {
  resolving: AbortController
  path?: string
  unwatch?: () => void
  timer?: ReturnType<typeof setTimeout>
  checking?: boolean
}

/** The transcript size last seen with a child up, and where the journal stood then. */
type Baseline = { position: string; size: number }

export type AtRestHistoryFollower = {
  /** Starts watching a chat that became shown; showing it again checks the transcript at once. */
  follow: (sessionId: string) => void
  /** Stops once no viewer shows the chat. */
  unfollow: (sessionId: string) => void
  /** Drops what it kept for a chat that closed. */
  forget: (sessionId: string) => void
}

export type AtRestHistoryFollowInput = {
  /** Imports at rest; does nothing while a child holds the chat. */
  request: (sessionId: string) => void
  /** Null with no child running; otherwise where the chat's journal stands. */
  childJournalPosition: (sessionId: string) => string | null
  /** The transcript file, or null when it can't be found. */
  historyPath: (sessionId: string, signal: AbortSignal) => Promise<string | null>
  /** Stops the chat's child only if it holds no work. */
  releaseIdle: (sessionId: string) => Promise<void>
  watchFile?: (path: string, changed: () => void) => () => void
  fileSize?: (path: string) => Promise<number | null>
  settleMs?: number
}

function watchTranscript(path: string, changed: () => void): () => void {
  try {
    const watcher = watch(path, { persistent: false }, changed)
    watcher.on('error', () => watcher.close())
    return () => watcher.close()
  } catch {
    return () => {}
  }
}

async function transcriptSize(path: string): Promise<number | null> {
  const info = await stat(path).catch(() => null)
  return info?.isFile() ? info.size : null
}

export function createAtRestHistoryFollower(
  input: AtRestHistoryFollowInput
): AtRestHistoryFollower {
  const states = new Map<string, FollowState>()
  // Outlives hiding the chat: dropped once no child runs, when there is nothing left to compare.
  const baselines = new Map<string, Baseline>()
  const watchFile = input.watchFile ?? watchTranscript
  const fileSize = input.fileSize ?? transcriptSize
  const settleMs = input.settleMs ?? AT_REST_HISTORY_FOLLOW_SETTLE_MS
  const current = (sessionId: string, state: FollowState): boolean =>
    states.get(sessionId) === state

  const schedule = (sessionId: string, state: FollowState, delay = settleMs): void => {
    clearTimeout(state.timer)
    state.timer = setTimeout(() => void check(sessionId, state).catch(() => {}), delay)
    state.timer.unref?.()
  }

  const check = async (sessionId: string, state: FollowState): Promise<void> => {
    state.timer = undefined
    if (!current(sessionId, state) || !state.path) {
      return
    }
    if (state.checking) {
      schedule(sessionId, state)
      return
    }
    const position = input.childJournalPosition(sessionId)
    if (position === null) {
      baselines.delete(sessionId)
      input.request(sessionId)
      return
    }
    state.checking = true
    try {
      const size = await fileSize(state.path)
      if (!current(sessionId, state) || size === null) {
        return
      }
      const before = baselines.get(sessionId)
      baselines.set(sessionId, { position, size })
      if (before?.position === position && size > before.size) {
        baselines.delete(sessionId)
        await input.releaseIdle(sessionId).catch(() => {})
        if (current(sessionId, state)) {
          input.request(sessionId)
          schedule(sessionId, state, AFTER_RELEASE_MS)
        }
      }
    } finally {
      state.checking = false
    }
  }

  const start = async (sessionId: string, state: FollowState): Promise<void> => {
    const path = await input.historyPath(sessionId, state.resolving.signal).catch(() => null)
    if (!current(sessionId, state)) {
      return
    }
    if (!path) {
      // Nothing to watch yet; the next time the chat is shown tries again.
      states.delete(sessionId)
      return
    }
    state.path = path
    state.unwatch = watchFile(path, () => schedule(sessionId, state))
    // Imports what another app wrote while the chat was hidden, else notes where things stand so
    // the first change after this can tell who wrote it.
    await check(sessionId, state)
  }

  return {
    follow: (sessionId) => {
      const shown = states.get(sessionId)
      if (shown) {
        if (shown.path) {
          schedule(sessionId, shown, 0)
        }
        return
      }
      const state: FollowState = { resolving: new AbortController() }
      states.set(sessionId, state)
      void start(sessionId, state).catch(() => {})
    },
    unfollow: (sessionId) => {
      const state = states.get(sessionId)
      if (!state) {
        return
      }
      states.delete(sessionId)
      state.resolving.abort()
      clearTimeout(state.timer)
      state.unwatch?.()
    },
    forget: (sessionId) => {
      baselines.delete(sessionId)
    }
  }
}
