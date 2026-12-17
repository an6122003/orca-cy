import { readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { getAppEnvironment, hasAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { isProcessAlive } from '../daemon/endpoint/identity/daemon-process-inspection'
import {
  DEFAULT_CLAUDE_DESKTOP_PROFILE_ID,
  type ClaudeDesktopAccount,
  type ClaudeDesktopIndex,
  type ClaudeDesktopProfile,
  type ClaudeDesktopSessionEntry,
  type ClaudeLiveSessionEntry
} from '../../shared/claude-desktop/claude-desktop-session-types'
import { claudeDesktopEntriesFromRecord, isRecord, stringField } from './claude-desktop-record'
import { readClaudeLauncherNames } from './claude-desktop-launcher-names'
import { fileRecordUnderProject } from './claude-desktop-project-folder'

export { claudeDesktopEntriesFromRecord } from './claude-desktop-record'

// Desktop's own folder is `Claude`; a second profile is a sibling folder such as `Claude-Second`.
const PROFILE_FOLDER = /^Claude(?:[-_ ].+)?$/

type CachedRecord = { mtimeMs: number; entries: ClaudeDesktopSessionEntry[] }
const recordCache = new Map<string, CachedRecord>()

function appDataPath(): string {
  if (hasAppEnvironment()) {
    return getAppEnvironment().getPath('appData')
  }
  const home = homedir()
  if (process.platform === 'darwin') {
    return join(home, 'Library', 'Application Support')
  }
  if (process.platform === 'win32') {
    return process.env.APPDATA || join(home, 'AppData', 'Roaming')
  }
  return process.env.XDG_CONFIG_HOME || join(home, '.config')
}

export function claudeDesktopProfilePath(profileId: string): string {
  return join(appDataPath(), profileId)
}

function claudeConfigDir(): string {
  return process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
}

async function readJson(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch {
    return null
  }
}

async function listDirs(path: string): Promise<string[]> {
  try {
    const entries = await readdir(path, { withFileTypes: true })
    return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name)
  } catch {
    return []
  }
}

export function claudeDesktopProfileLabel(folder: string): string {
  return folder.replace(/[-_\s]+/g, ' ').trim()
}

/** Every Desktop data folder that has stored a Claude Code session, Desktop's own first. */
export async function listClaudeDesktopProfiles(): Promise<ClaudeDesktopProfile[]> {
  const root = appDataPath()
  const profiles: ClaudeDesktopProfile[] = []
  const launcherNames = await readClaudeLauncherNames()
  for (const folder of await listDirs(root)) {
    if (!PROFILE_FOLDER.test(folder)) {
      continue
    }
    if ((await listDirs(join(root, folder, 'claude-code-sessions'))).length === 0) {
      continue
    }
    profiles.push({
      id: folder,
      label: launcherNames.get(folder) ?? claudeDesktopProfileLabel(folder),
      isDefault: folder === DEFAULT_CLAUDE_DESKTOP_PROFILE_ID
    })
  }
  return profiles.sort(
    (a, b) => Number(b.isDefault) - Number(a.isDefault) || a.label.localeCompare(b.label)
  )
}

async function readRecordFolder(
  folder: string,
  profileId: string,
  accountId: string,
  seen: Set<string>
): Promise<ClaudeDesktopSessionEntry[]> {
  let names: string[] = []
  try {
    names = (await readdir(folder)).filter(
      (name) => name.startsWith('local_') && name.endsWith('.json')
    )
  } catch {
    return []
  }
  const out: ClaudeDesktopSessionEntry[] = []
  for (const name of names) {
    const path = join(folder, name)
    seen.add(path)
    let mtimeMs = 0
    try {
      mtimeMs = (await stat(path)).mtimeMs
    } catch {
      continue
    }
    const cached = recordCache.get(path)
    if (cached && cached.mtimeMs === mtimeMs) {
      out.push(...cached.entries)
      continue
    }
    const record = await readJson(path)
    const entries = claudeDesktopEntriesFromRecord(record, profileId, accountId)
    recordCache.set(path, { mtimeMs, entries })
    // Each time Desktop writes an Orca workspace chat under the workspace's name, file it back
    // under its project.
    void fileRecordUnderProject(path, record, mtimeMs).catch(() => false)
    out.push(...entries)
  }
  return out
}

export type SignedIn = { accountId: string | null; orgId: string | null }

/** The account and organization a profile is signed in to, from its config.json. */
export async function readSignedIn(profileId: string): Promise<SignedIn> {
  const config = await readJson(join(claudeDesktopProfilePath(profileId), 'config.json'))
  return isRecord(config)
    ? {
        accountId: stringField(config, 'lastKnownAccountUuid'),
        orgId: stringField(config, 'lastActiveOrgUuid')
      }
    : { accountId: null, orgId: null }
}

/** Desktop lists only the signed-in account's sessions in its current organization; a session
 *  kept for another one cannot be opened there until the person switches. When the config does
 *  not say, every folder counts. */
export function isListedByDesktop(signedIn: SignedIn, accountId: string, orgId: string): boolean {
  return (
    (signedIn.accountId === null || signedIn.accountId === accountId) &&
    (signedIn.orgId === null || signedIn.orgId === orgId)
  )
}

async function readDesktopSessions(
  accountsByProfile: ReadonlyMap<string, readonly string[]>
): Promise<ClaudeDesktopSessionEntry[]> {
  const seen = new Set<string>()
  const out: ClaudeDesktopSessionEntry[] = []
  for (const [profileId, accountIds] of accountsByProfile) {
    const sessionsRoot = join(claudeDesktopProfilePath(profileId), 'claude-code-sessions')
    const signedIn = await readSignedIn(profileId)
    for (const accountId of accountIds) {
      for (const orgId of await listDirs(join(sessionsRoot, accountId))) {
        if (!isListedByDesktop(signedIn, accountId, orgId)) {
          continue
        }
        out.push(
          ...(await readRecordFolder(
            join(sessionsRoot, accountId, orgId),
            profileId,
            accountId,
            seen
          ))
        )
      }
    }
  }
  for (const path of recordCache.keys()) {
    if (!seen.has(path)) {
      recordCache.delete(path)
    }
  }
  return out
}

/** Sign-in emails from Claude Code's logins on this computer, by account id. Desktop keeps its
 *  own sign-in encrypted, so an account no Claude Code login names has no email here. */
async function readAccountEmails(): Promise<Map<string, string>> {
  const emails = new Map<string, string>()
  for (const path of [join(homedir(), '.claude.json'), join(claudeConfigDir(), '.claude.json')]) {
    const login = await readJson(path)
    const account = isRecord(login) && isRecord(login.oauthAccount) ? login.oauthAccount : null
    const id = account ? stringField(account, 'accountUuid') : null
    const email = account ? stringField(account, 'emailAddress') : null
    if (id && email) {
      emails.set(id, email)
    }
  }
  return emails
}

async function readAccounts(
  accountsByProfile: ReadonlyMap<string, readonly string[]>
): Promise<ClaudeDesktopAccount[]> {
  const emails = await readAccountEmails()
  const out: ClaudeDesktopAccount[] = []
  for (const [profileId, accountIds] of accountsByProfile) {
    const currentId = (await readSignedIn(profileId)).accountId
    for (const id of accountIds) {
      out.push({ profileId, id, label: emails.get(id) ?? null, current: id === currentId })
    }
  }
  return out
}

async function readLiveSessions(): Promise<ClaudeLiveSessionEntry[]> {
  const registry = join(claudeConfigDir(), 'sessions')
  let names: string[] = []
  try {
    names = (await readdir(registry)).filter((name) => name.endsWith('.json'))
  } catch {
    return []
  }
  const out: ClaudeLiveSessionEntry[] = []
  for (const name of names) {
    const record = await readJson(join(registry, name))
    if (!isRecord(record)) {
      continue
    }
    const sessionId = stringField(record, 'sessionId')
    const status = record.status
    const pid = record.pid
    if (
      !sessionId ||
      typeof pid !== 'number' ||
      (status !== 'busy' && status !== 'idle' && status !== 'waiting') ||
      !isProcessAlive(pid)
    ) {
      continue
    }
    out.push({ sessionId, status, entrypoint: stringField(record, 'entrypoint') })
  }
  return out
}

/** What every Claude Desktop profile and running `claude` processes know about sessions here. */
export async function readClaudeDesktopIndex(): Promise<ClaudeDesktopIndex> {
  const profiles = await listClaudeDesktopProfiles()
  const accountsByProfile = new Map<string, string[]>()
  for (const profile of profiles) {
    accountsByProfile.set(
      profile.id,
      await listDirs(join(claudeDesktopProfilePath(profile.id), 'claude-code-sessions'))
    )
  }
  const [sessions, accounts, live] = await Promise.all([
    readDesktopSessions(accountsByProfile),
    readAccounts(accountsByProfile),
    readLiveSessions()
  ])
  return { available: profiles.length > 0, profiles, accounts, sessions, live }
}
