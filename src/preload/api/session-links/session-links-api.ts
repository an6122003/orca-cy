import type {
  ClaudeCloudSessionList,
  ClaudeDesktopIndex,
  ClaudeDesktopProfileNames,
  ClaudeTranscriptLookup
} from '../../../shared/claude-desktop/claude-desktop-session-types'
import type {
  ClaudeRemoteSessionDetails,
  ClaudeRemoteSessionOpen,
  ClaudeRemoteSessionOpenArgs,
  ClaudeRemoteSessionProgress
} from '../../../shared/claude-remote/claude-remote-session-types'
import type {
  SessionsViewReply,
  SessionsViewRequest
} from '../../../shared/sessions-view/sessions-view-types'

/** Claude Desktop's sidebar and the bots' attached sessions, for the left sidebar's Sessions list. */
export type SessionLinksApi = {
  getClaudeDesktopIndex: () => Promise<ClaudeDesktopIndex>
  /** Names Orca's Claude logins after the Desktop profile signed in to the same account. */
  getClaudeDesktopProfileNames: () => Promise<ClaudeDesktopProfileNames>
  /** Adds a Claude Code session to a Desktop profile's sidebar (once) and opens it there; Desktop's
   *  own profile when none is named. A cloud session opens by claude.ai's id or its chat's. */
  openInClaudeDesktop: (args: {
    sessionId: string
    background?: boolean
    profileId?: string
    /** The profile's own record (`local_…`): opens it there, even when its transcript is gone. */
    desktopId?: string
  }) => Promise<void>
  /** Opens a Codex session's thread in the Codex app, or an Antigravity session's folder in
   *  Antigravity, which has no link to one conversation. */
  openInApp: (args: {
    app: 'codex' | 'antigravity'
    sessionId: string
    cwd: string | null
  }) => Promise<void>
  /** Bot id → session ids under `## Attached` in the bot's memory/sessions.md. */
  listBotSessions: () => Promise<Record<string, string[]>>
  /** Bot id → the folders (home expanded) whose sessions are all the bot's. */
  listBotFolders: () => Promise<Record<string, string[]>>
  /** Archives the session in every Claude Desktop profile that lists it; the count changed. */
  archiveInClaudeDesktop: (args: { sessionId: string }) => Promise<number>
  /** A Claude Code session's transcript on this computer and its recorded folder, found as the
   *  session scan finds them; null when Claude Code deleted the file. */
  findClaudeTranscript: (args: { sessionId: string }) => Promise<ClaudeTranscriptLookup>
  /** A Desktop profile's cloud sessions, read from Claude Code's own picker. */
  listClaudeCloudSessions: (args: {
    profileId: string
    trust?: boolean
    fresh?: boolean
  }) => Promise<ClaudeCloudSessionList>
  /** Downloads a cloud session's history from claude.ai through the profile's Orca browser
   *  sign-in and links its chat to the session, which keeps running where it runs. */
  prepareRemoteClaudeSession: (
    args: ClaudeRemoteSessionOpenArgs
  ) => Promise<ClaudeRemoteSessionOpen>
  /** What claude.ai reports about the newest cloud sessions (model, effort, context, repo), read
   *  through an Orca browser profile's sign-in; null when that profile is not signed in. */
  remoteClaudeSessionDetails: (args: {
    partition: string
  }) => Promise<ClaudeRemoteSessionDetails[] | null>
  /** How far each cloud session download got; returns the unsubscribe. */
  onRemoteClaudeProgress: (callback: (progress: ClaudeRemoteSessionProgress) => void) => () => void
  /** A phone's request for the Sessions view; the renderer answers with replySessionsView. */
  onSessionsViewRequest: (
    callback: (data: { requestId: string; request: SessionsViewRequest }) => void
  ) => () => void
  replySessionsView: (reply: { requestId: string; reply: SessionsViewReply }) => void
  setBotSession: (args: {
    botId: string
    agent: string
    sessionId: string
    title: string
    attached: boolean
    /** A cloud session: what Orca needs to read and message it for the bot. */
    cloud?: { remoteId: string; partition: string }
  }) => Promise<void>
}
