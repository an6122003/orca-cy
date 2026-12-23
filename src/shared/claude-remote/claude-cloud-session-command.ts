// `orca cloud-session`: how a bot (or any agent here) reads and messages a claude.ai cloud session
// someone gave it. Only sessions attached to a bot or opened as a chat in Orca can be reached.

/** The agent name a bot's memory/sessions.md gives a cloud session. */
export const CLAUDE_CLOUD_SESSION_AGENT = 'claude-cloud'

export const CLOUD_SESSION_READ_DEFAULT = 20
export const CLOUD_SESSION_READ_MAX = 100
export const CLOUD_SESSION_TEXT_MAX = 100_000

export type CloudSessionState = 'needs-you' | 'working' | 'idle'

export type CloudSessionRow = {
  /** Its id in Orca, as the bot's list writes it. */
  id: string
  title: string
  /** Null when claude.ai did not say (signed out, or an old session its list no longer gives). */
  state: CloudSessionState | null
  /** The repository it works in (`owner/repo`). */
  project: string | null
  /** Whether the computer running it is connected to claude.ai now. */
  connected: boolean | null
}

export type CloudSessionMessage = {
  role: 'user' | 'assistant'
  text: string
  at: string | null
}

export type CloudSessionListResult = { sessions: CloudSessionRow[] }
export type CloudSessionReadResult = {
  session: CloudSessionRow
  /** Oldest first. */
  messages: CloudSessionMessage[]
}
export type CloudSessionSendResult = { session: CloudSessionRow }
