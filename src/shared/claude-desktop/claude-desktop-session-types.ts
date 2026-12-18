/** A pull request Desktop saw a session open or work on. */
export type ClaudeDesktopPullRequest = {
  number: number
  state: 'open' | 'merged' | 'closed'
  url: string | null
}

/** A Claude Code session Claude Desktop lists in its sidebar, read from Desktop's own records. */
export type ClaudeDesktopSessionEntry = {
  cliSessionId: string
  /** The record's newest Claude Code session; the older ids it went through share the record. */
  currentCliSessionId: string
  /** Desktop's own id for the record (`local_…`). */
  desktopId: string | null
  /** The Desktop record it was started from (a sub-session) or forked from. */
  parentDesktopId: string | null
  /** A fork of its parent rather than a sub-session the parent started. */
  fork: boolean
  /** Oldest first, as Desktop lists them. */
  pullRequests: ClaudeDesktopPullRequest[]
  /** Desktop's one-line status after the last turn, else its wrap-up recap. */
  statusLine: string | null
  /** The Desktop profile (data folder) that lists it, e.g. `Claude` or `Claude-Second`. */
  profileId: string
  accountId: string
  title: string | null
  /** The folder Desktop files it under: where it started (a worktree session's own repo), null
   *  for a scratch session, which Desktop lists under No folder. */
  folder: string | null
  /** Where it runs now. On an SSH session, a path on that host. */
  cwd: string | null
  /** The SSH host it runs on; null when it runs on this computer. */
  sshHost: string | null
  /** Pinned in Desktop's sidebar. */
  pinned: boolean
  /** A /btw side chat, which Desktop's sidebar leaves out. */
  sideChat: boolean
  createdAt: number | null
  archived: boolean
  /** Desktop stopped mid-turn to ask the person something. */
  needsYou: boolean
  /** The agent wrote after the person last looked at the session in Desktop. */
  unseenReply: boolean
  lastActivityAt: number | null
  /** When the person last looked at it in this profile; null when they never opened it there. */
  lastFocusedAt: number | null
}

/** A `claude` process that is running now, from Claude Code's live session registry. */
export type ClaudeLiveSessionEntry = {
  sessionId: string
  status: 'busy' | 'idle' | 'waiting'
  /** Who started it, e.g. `claude-desktop` or `cli`. */
  entrypoint: string | null
}

/** One Claude Desktop data folder. A second profile is Desktop started with `--user-data-dir`. */
export type ClaudeDesktopProfile = {
  /** The data folder's name, e.g. `Claude` or `Claude-Second`. */
  id: string
  /** The folder's name as words, e.g. "Claude Second". */
  label: string
  /** Desktop's own folder, the one it uses when started normally. */
  isDefault: boolean
}

export type ClaudeDesktopAccount = {
  profileId: string
  id: string
  /** The sign-in email when a Claude Code login on this computer names the account. */
  label: string | null
  /** The account the profile is signed in to now. */
  current: boolean
}

export type ClaudeDesktopIndex = {
  /** False when Claude Desktop has never stored a Claude Code session on this computer. */
  available: boolean
  profiles: ClaudeDesktopProfile[]
  accounts: ClaudeDesktopAccount[]
  sessions: ClaudeDesktopSessionEntry[]
  live: ClaudeLiveSessionEntry[]
}

/** Which Claude Desktop profile each of Orca's own Claude logins is signed in to, matched by
 *  account id. Empty unless Desktop runs more than one profile. */
export type ClaudeDesktopProfileNames = {
  /** The profile signed in to the same account as Claude Code's own login, if one is. */
  systemDefault: string | null
  /** Orca account id → the profile signed in to that account. */
  byAccountId: Record<string, string>
  /** Desktop profile id → the Claude Code login on this computer for the same account. */
  loginByProfileId: Record<string, ClaudeDesktopProfileLogin>
}

/** One row of Claude Code's cloud-session picker (`claude --teleport`), as it shows it. */
export type ClaudeCloudSession = {
  /** The row's number in the picker, from 1. */
  index: number
  /** As the picker words it, e.g. "2h ago". */
  updated: string
  /** "Remote Control" for a session that runs on a computer, else where it was started. */
  origin: string
  title: string
}

export type ClaudeCloudSessionList =
  | { status: 'ok'; sessions: ClaudeCloudSession[] }
  /** Claude asks to trust Orca's empty helper folder first; the person answers in Orca. */
  | { status: 'needs-trust' }
  | { status: 'error'; message: string }

/** Claude Code's own login (System default), or one of Orca's account folders. */
export type ClaudeDesktopProfileLogin =
  | { kind: 'system-default' }
  | { kind: 'config-dir'; configDir: string }

export const EMPTY_CLAUDE_DESKTOP_PROFILE_NAMES: ClaudeDesktopProfileNames = {
  systemDefault: null,
  byAccountId: {},
  loginByProfileId: {}
}

export const EMPTY_CLAUDE_DESKTOP_INDEX: ClaudeDesktopIndex = {
  available: false,
  profiles: [],
  accounts: [],
  sessions: [],
  live: []
}

export const DEFAULT_CLAUDE_DESKTOP_PROFILE_ID = 'Claude'

/** A Claude Code session id, as Desktop's resume link and the bots' session lists take it. */
export const CLAUDE_SESSION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A Claude Code session's transcript on this computer and the folder it recorded; null when
 *  the file is gone. */
export type ClaudeTranscriptLookup = { path: string; cwd: string | null } | null
