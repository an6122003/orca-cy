// Reads Claude Code's cloud-session picker (`claude --teleport`) off its rendered screen.
import type {
  ClaudeCloudSession,
  ClaudeCloudSessionList
} from '../../shared/claude-desktop/claude-desktop-session-types'

const ROW = /^\s*(?:❯\s*)?(\d+)\.\s+(\S.*?)\s{2,}(\S.*?)\s{2,}(\S.*?)\s*$/
const TRUST = /trust this folder/i
// The loading screen also says "esc to cancel"; only the list says "to navigate".
const READY = /to navigate/i
const EMPTY = /no (?:remote |cloud |teleport(?:able)? )?sessions/i

const MENU_OPTION = /^\s*(❯)?\s*(?:\d+\.\s*)?(yes|no)\b/i
const TRUST_YES = /^\s*(?:❯)?\s*(?:\d+\.\s*)?yes\b.*trust/i

/** How far the trust question's cursor is from "Yes, I trust this folder": a positive number of
 *  rows down, negative up, 0 when it is on it, null when the question isn't readable. The order
 *  of its answers differs between Claude Code versions, so it is read, never assumed. */
export function trustMenuMoves(lines: readonly string[]): number | null {
  const options = lines.filter((line) => MENU_OPTION.test(line))
  const cursor = options.findIndex((line) => MENU_OPTION.exec(line)?.[1] === '❯')
  const yes = options.findIndex((line) => TRUST_YES.test(line))
  return cursor === -1 || yes === -1 ? null : yes - cursor
}

/** The picker's state on a screen: its rows once shown, a trust question, or null while loading. */
export function readTeleportScreen(lines: readonly string[]): ClaudeCloudSessionList | null {
  // The list first: an answered trust question can stay in the scrollback above it.
  if (!lines.some((line) => READY.test(line))) {
    if (lines.some((line) => TRUST.test(line))) {
      return { status: 'needs-trust' }
    }
    return lines.some((line) => EMPTY.test(line)) ? { status: 'ok', sessions: [] } : null
  }
  const sessions: ClaudeCloudSession[] = []
  for (const line of lines) {
    const match = ROW.exec(line)
    if (match && match[1] && match[2] && match[3] && match[4]) {
      sessions.push({
        index: Number(match[1]),
        updated: match[2],
        origin: match[3],
        title: match[4]
      })
    }
  }
  return { status: 'ok', sessions }
}

/** The last words Claude printed, for an error when the picker never showed. */
export function screenMessage(lines: readonly string[]): string {
  const text = lines.map((line) => line.trim()).filter((line) => line && !/^[─━-]+$/.test(line))
  return text.slice(-3).join(' ') || 'Claude did not show its cloud sessions.'
}
