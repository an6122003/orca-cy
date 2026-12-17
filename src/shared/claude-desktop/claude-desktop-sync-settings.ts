/** Which Claude chats Orca starts get added to Claude Desktop's sidebar, once their turn ends. */
export type ClaudeDesktopSyncMode = 'off' | 'chats' | 'chats-and-bots'

export type ClaudeDesktopSyncSettings = {
  /** Chats when absent (see loadedClaudeDesktopSync). Bot chats stay out of Desktop unless the
   *  mode says otherwise. */
  claudeDesktopSyncMode?: ClaudeDesktopSyncMode
  /** When the mode was last turned on (ms); only sessions started after it are added. */
  claudeDesktopSyncSince?: number | null
}

export function resolveClaudeDesktopSyncMode(
  settings: ClaudeDesktopSyncSettings | null | undefined
): ClaudeDesktopSyncMode {
  const mode = settings?.claudeDesktopSyncMode
  return mode === 'chats' || mode === 'chats-and-bots' ? mode : 'off'
}

const DAY_MS = 24 * 60 * 60 * 1000

/** As loaded: chats go to Claude Desktop unless the person turned that off. Until a choice is
 *  saved, the clock starts a day back, so the chats of the day Orca came along are added too. */
export function loadedClaudeDesktopSync(
  settings: ClaudeDesktopSyncSettings | null | undefined,
  now: number
): Required<ClaudeDesktopSyncSettings> {
  const mode = settings?.claudeDesktopSyncMode
  if (mode === 'off' || mode === 'chats' || mode === 'chats-and-bots') {
    return {
      claudeDesktopSyncMode: mode,
      claudeDesktopSyncSince: settings?.claudeDesktopSyncSince ?? null
    }
  }
  return { claudeDesktopSyncMode: 'chats', claudeDesktopSyncSince: now - DAY_MS }
}
