// A Claude Code session that runs on another computer (Remote Control) or in Anthropic's cloud,
// opened as an Orca chat: its history is downloaded from claude.ai and each message is relayed.

/** Only Orca's own isolated browser profiles may lend their claude.ai sign-in to a relay: the
 *  default Orca profile's (`persist:orca-browser-session-<id>`) or another Orca profile's
 *  (`persist:orca-profile-<profile>-browser-session-<id>`). */
const CLAUDE_REMOTE_PARTITION = /^persist:orca-(?:profile-[A-Za-z0-9_-]+-)?browser-session-[^/\\]+$/

/** The hidden `orca` CLI command that stands in for `claude` in a remote session's chat. */
export const CLAUDE_REMOTE_BRIDGE_COMMAND = 'claude-remote-bridge'

/** Where the bridge reaches Orca and which chat it serves; set on the bridge's environment. */
export const CLAUDE_REMOTE_ENDPOINT_ENV = 'ORCA_CLAUDE_REMOTE_ENDPOINT'
export const CLAUDE_REMOTE_TOKEN_ENV = 'ORCA_CLAUDE_REMOTE_TOKEN'

/** The Claude Code version the bridge reports: it gates the launch flags Orca passes, which the
 *  bridge accepts and ignores. */
export const CLAUDE_REMOTE_BRIDGE_VERSION = '2.1.341'

/** The sidebar's cloud profile when Claude Desktop has no profiles here: Claude Code's own
 *  default account on this computer. */
export const CLAUDE_CLOUD_SYSTEM_PROFILE = 'system-default'

/** Main tells the renderer how far a download got, on this channel, for the request it names. */
export const CLAUDE_REMOTE_PROGRESS_CHANNEL = 'sessionLinks:remoteClaudeProgress'

export type ClaudeRemoteSessionProgress = {
  requestId: string
  phase: 'finding' | 'downloading' | 'saving'
  /** The conversation's messages read so far. */
  messages: number
}

export type ClaudeRemoteSessionOpenArgs = {
  /** The Claude Desktop profile whose account owns the session, as the sidebar lists it. */
  profileId: string
  /** The Orca browser profile signed in to claude.ai as that account. */
  partition: string
  title: string
  /** The workspace folder the chat opens in; null for the home folder. */
  cwd: string | null
  /** Names this open in its progress events. */
  requestId?: string
}

export type ClaudeRemoteSessionOpen =
  /** `cwd` is the folder the history was saved for, where the chat must open. */
  | { status: 'ok'; providerSessionId: string; cwd: string }
  /** claude.ai has no sign-in in that browser profile yet; `cwd` as for 'ok'. */
  | { status: 'signin'; cwd: string }
  | { status: 'not-found' }
  | { status: 'error'; message: string }

/** What claude.ai reports about a cloud session: what it runs, how full its context is, where. */
export type ClaudeRemoteSessionDetails = {
  title: string
  /** claude.ai's id for it (`cse_…`), and the session it was forked or started from, which
   *  claude.ai names in its other spelling (`session_…`); null when it has none. */
  id: string | null
  parentId: string | null
  /** The Claude session id Orca gives it, which a bot's session list names it by. */
  orcaId: string | null
  /** How it is doing, as Claude's own list marks it: running a turn, waiting on the person, or
   *  holding a reply they haven't read. */
  working: boolean
  needsYou: boolean
  unread: boolean
  /** A fork of its parent (claude.ai titles one "fork …"), not a session the parent started. */
  fork: boolean
  /** The model id it runs (`claude-opus-5-5`) and its effort level, when reported. */
  model: string | null
  effort: string | null
  /** Tokens in its context window and the window's size, when reported. */
  context: { used: number; max: number } | null
  /** The repository it works in (`owner/repo`) and its branch there. */
  repository: string | null
  branch: string | null
  /** Whether the computer running it is connected to claude.ai now. */
  connected: boolean
  claudeCodeVersion: string | null
}

export function isClaudeRemotePartition(partition: string): boolean {
  return CLAUDE_REMOTE_PARTITION.test(partition)
}

/** The session id the remote Claude Code stamps on its own messages; viewers' requests carry
 *  theirs, so only the remote's messages count. */
export function claudeRemoteWorkerSessionId(event: Record<string, unknown>): string | null {
  const type = event.type
  const own = type === 'assistant' || type === 'result' || type === 'system'
  return own && typeof event.session_id === 'string' && event.session_id.length > 0
    ? event.session_id
    : null
}
