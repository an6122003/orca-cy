// The Sessions view the desktop sidebar shows, as a phone reads it: the projects' sessions in the
// sidebar's own order and state, and each Claude profile's cloud sessions. The desktop window
// answers, so the phone sees exactly what the sidebar shows.

import type { Bot } from '../bots/bot-record-schemas'
import type { RepoIcon } from '../repository/appearance/repo-icon'

export const SESSIONS_VIEW_REQUEST_CHANNEL = 'sessionsView:request'
export const SESSIONS_VIEW_REPLY_CHANNEL = 'sessionsView:reply'

/** How a row is doing, as the sidebar's dot shows it. */
export type SessionsViewRowState = 'working' | 'needs-you' | 'unread' | null

/** An Orca chat a row opens. */
export type SessionsViewChat = { sessionId: string; workspaceId: string }

/** The conversation a new chat takes over, and the workspace it opens in. */
export type SessionsViewResume = { providerSessionId: string; workspaceId: string }

export type SessionsViewRow = {
  id: string
  title: string
  agent: string
  /** The app it belongs to, e.g. "Claude Second", "Codex". */
  appLabel: string
  updatedAt: number | null
  state: SessionsViewRowState
  /** What it last did or is waiting on. */
  statusLine: string | null
  /** Nested under the row above it (a session it started). */
  nested: boolean
  /** Forked from that row rather than started by it. */
  fork: boolean
  chat: SessionsViewChat | null
  /** No chat yet: the conversation a new chat takes over, and the workspace it opens in. */
  resume: SessionsViewResume | null
  /** No chat and no resume yet, only because its folder is no Orca project here (or it is a Claude
   *  Desktop row whose transcript the scan left out): a phone asks `prepare-resume` for one. */
  prepareResume: boolean
  /** The Claude Desktop profiles that list it, for the phone's profile switch. */
  profileIds: string[]
}

/** A bot on this computer, drawn as the desktop draws its picture. */
export type SessionsViewBot = Pick<Bot, 'id' | 'name' | 'avatar' | 'avatarColor' | 'avatarOutfit'>

/** A project's mark as the sidebar draws it: its icon and the color behind letters and glyphs. */
export type SessionsViewMark = { icon: RepoIcon; color: string }

/** A Claude Desktop profile the switch offers: its name and the short one the switch shows. */
export type SessionsViewProfile = { id: string; label: string; short: string }

export type SessionsViewGroup = {
  key: string
  label: string
  rows: SessionsViewRow[]
  /** The Orca project's mark; null for a folder that is no project. */
  mark?: SessionsViewMark | null
  /** Bots whose folders hold this group's folder. */
  bots?: SessionsViewBot[]
}

export type SessionsViewSnapshot = {
  /** Every profile's sessions, whichever profile the computer's sidebar shows. */
  groups: SessionsViewGroup[]
  /** With two or more, the phone offers All or one profile, as the sidebar's switch does. */
  profiles: SessionsViewProfile[]
  /** When the sidebar last published it; the sidebar keeps it current while it is mounted. */
  takenAt: number
}

export type SessionsViewCloudSession = {
  title: string
  /** The repository (`owner/repo`) it works in; null when claude.ai names none. */
  project: string | null
  /** How deep it sits under the session it was forked or started from; 0 at the top. */
  depth: number
  fork: boolean
  /** Where it runs, e.g. "claude.ai" or a computer's name. */
  origin: string
  /** When it last changed, as Claude Code's picker says it ("2h ago"). */
  updated: string
  model: string | null
  effort: string | null
  context: { used: number; max: number } | null
  state: SessionsViewRowState
  /** Its chat on this computer, once opened. */
  chat: SessionsViewChat | null
  /** Its page on claude.ai; null until claude.ai says which session the row is. */
  webUrl: string | null
  /** The bots that have it; null while it can't be given to one, for the same reason. */
  botIds: string[] | null
}

export type SessionsViewCloudProfile = {
  id: string
  label: string
  /** Why it lists nothing: Claude must trust Orca's helper folder, or listing failed. */
  problem: string | null
  sessions: SessionsViewCloudSession[]
}

export type SessionsViewRequest =
  | { kind: 'snapshot' }
  | { kind: 'cloud' }
  | { kind: 'open-cloud'; profileId: string; title: string }
  /** Deletes its chat on the computer and downloads the session afresh, as the sidebar's menu does. */
  | { kind: 'redownload-cloud'; profileId: string; title: string }
  /** Adds the session to a bot's list or takes it off, as the sidebar menu's "Give to bot" does. */
  | {
      kind: 'give-cloud'
      profileId: string
      title: string
      botId: string
      attached: boolean
    }
  /** Adds a row's recorded folder to Orca when no project holds it, then says how it resumes. */
  | { kind: 'prepare-resume'; rowId: string }

export type SessionsViewReply =
  | { kind: 'snapshot'; snapshot: SessionsViewSnapshot | null }
  /** `bots`: those on this computer, which a session can be given to. */
  | { kind: 'cloud'; profiles: SessionsViewCloudProfile[]; bots: SessionsViewBot[] }
  | { kind: 'open-cloud'; chat: SessionsViewChat }
  | { kind: 'give-cloud' }
  | { kind: 'prepare-resume'; resume: SessionsViewResume }
  | { kind: 'error'; message: string }
