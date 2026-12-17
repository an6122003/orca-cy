import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type {
  ClaudeDesktopAccount,
  ClaudeDesktopIndex,
  ClaudeDesktopSessionEntry,
  ClaudeLiveSessionEntry
} from '../../../../../shared/claude-desktop/claude-desktop-session-types'

export type ClaudeDesktopProfileTarget = { id: string; label: string }

export type ClaudeDesktopLookup = {
  /** Every Desktop profile's record of it, the profile the person looked at it in last first. */
  entries: (sessionId: string) => readonly ClaudeDesktopSessionEntry[]
  /** The agent wrote after the person last looked at it in Desktop. */
  unseenReply: (sessionId: string) => boolean
  live: (sessionId: string) => ClaudeLiveSessionEntry | undefined
  /** The Claude Code session a Desktop record (`local_…`) holds now. */
  sessionForDesktopId: (desktopId: string) => string | null
  /** Desktop profiles a session can be opened in, Desktop's own first. */
  profiles: readonly ClaudeDesktopProfileTarget[]
  profileLabel: (profileId: string) => string
  groupLabel: (entry: ClaudeDesktopSessionEntry) => string
  /** The profile signed in to the account a session runs on, for one Desktop does not list yet. */
  accountProfile?: (session: AiVaultSession) => string | null
}

// Desktop marks a session seen a moment after its last write when the person is watching it.
const SEEN_GRACE_MS = 2_000

/** A profile that lists a session but never opened it (Desktop lists sessions another profile
 *  started) has no say while another profile has opened it. */
function unseenReply(entries: readonly ClaudeDesktopSessionEntry[]): boolean {
  const open = entries.filter((entry) => !entry.archived)
  const opened = open.filter((entry) => entry.lastFocusedAt !== null)
  const judges = opened.length > 0 ? opened : open
  if (judges.length === 0) {
    return false
  }
  const wrote = Math.max(...judges.map((entry) => entry.lastActivityAt ?? 0))
  const looked = Math.max(...judges.map((entry) => entry.lastFocusedAt ?? 0))
  return wrote > 0 && wrote > looked + SEEN_GRACE_MS
}

function accountKey(profileId: string, accountId: string): string {
  return `${profileId}/${accountId}`
}

/** With several Desktop profiles each one is its own group, named after its data folder ("Claude",
 *  "Claude Second"); a profile names an account only when it lists sessions from more than one. */
export function claudeDesktopLookup(
  index: ClaudeDesktopIndex,
  labels: { claudeDesktop: string; otherAccount: string }
): ClaudeDesktopLookup {
  const accounts = new Map<string, ClaudeDesktopAccount>(
    index.accounts.map((account) => [accountKey(account.profileId, account.id), account])
  )
  const isCurrent = (entry: ClaudeDesktopSessionEntry): boolean =>
    accounts.get(accountKey(entry.profileId, entry.accountId))?.current === true
  // Each profile keeps one record per session (its signed-in account's, else the newest); with
  // several profiles the one the person looked at it in last comes first.
  const better = (a: ClaudeDesktopSessionEntry, b: ClaudeDesktopSessionEntry): boolean =>
    (isCurrent(a) && !isCurrent(b)) ||
    (isCurrent(a) === isCurrent(b) && (a.lastActivityAt ?? 0) > (b.lastActivityAt ?? 0))
  const byProfile = new Map<string, Map<string, ClaudeDesktopSessionEntry>>()
  for (const entry of index.sessions) {
    const perProfile = byProfile.get(entry.cliSessionId) ?? new Map()
    const known = perProfile.get(entry.profileId)
    if (!known || better(entry, known)) {
      perProfile.set(entry.profileId, entry)
    }
    byProfile.set(entry.cliSessionId, perProfile)
  }
  // A profile that only lists a session another profile started (it was never opened there) can
  // carry the newer write time, so the last look decides first and the last write breaks ties.
  const entries = new Map<string, ClaudeDesktopSessionEntry[]>()
  for (const [sessionId, perProfile] of byProfile) {
    entries.set(
      sessionId,
      [...perProfile.values()].sort(
        (a, b) =>
          (b.lastFocusedAt ?? 0) - (a.lastFocusedAt ?? 0) ||
          (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0)
      )
    )
  }
  const live = new Map(index.live.map((entry) => [entry.sessionId, entry]))
  const byDesktopId = new Map<string, string>()
  for (const entry of index.sessions) {
    if (entry.desktopId) {
      byDesktopId.set(entry.desktopId, entry.currentCliSessionId)
    }
  }
  const accountsInUse = new Map<string, Set<string>>()
  for (const entry of [...entries.values()].flat()) {
    const used = accountsInUse.get(entry.profileId) ?? new Set<string>()
    used.add(entry.accountId)
    accountsInUse.set(entry.profileId, used)
  }
  const several = index.profiles.length > 1
  const profileNames = new Map(index.profiles.map((profile) => [profile.id, profile.label]))
  const profileLabel = (profileId: string): string =>
    several
      ? (profileNames.get(profileId) ?? profileId.replace(/[-_\s]+/g, ' '))
      : labels.claudeDesktop
  return {
    entries: (sessionId) => entries.get(sessionId) ?? [],
    unseenReply: (sessionId) => unseenReply(entries.get(sessionId) ?? []),
    live: (sessionId) => live.get(sessionId),
    sessionForDesktopId: (desktopId) => byDesktopId.get(desktopId) ?? null,
    profiles: index.profiles.map((profile) => ({
      id: profile.id,
      label: profileLabel(profile.id)
    })),
    profileLabel,
    groupLabel: (entry) => {
      const name = profileLabel(entry.profileId)
      const account = accounts.get(accountKey(entry.profileId, entry.accountId))
      const split = (accountsInUse.get(entry.profileId)?.size ?? 0) > 1
      return split && !account?.current
        ? `${name} · ${account?.label ?? labels.otherAccount}`
        : name
    }
  }
}
