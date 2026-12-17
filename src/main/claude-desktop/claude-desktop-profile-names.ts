// Pairs Orca's own Claude logins with the Claude Desktop profiles signed in to the same accounts,
// so the usage panel can name each login after its profile. Only account ids and emails are read
// from each login's `.claude.json`; never its credentials.

import { readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { getAppEnvironment, hasAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import {
  EMPTY_CLAUDE_DESKTOP_PROFILE_NAMES,
  type ClaudeDesktopProfileLogin,
  type ClaudeDesktopProfileNames
} from '../../shared/claude-desktop/claude-desktop-session-types'
import { isRecord, stringField } from './claude-desktop-record'
import { listClaudeDesktopProfiles, readSignedIn } from './claude-desktop-session-index'

/** The account a Claude Code login folder is signed in to, from its `.claude.json`. */
export async function readLoginAccountId(path: string): Promise<string | null> {
  try {
    const login: unknown = JSON.parse(await readFile(path, 'utf8'))
    const account = isRecord(login) && isRecord(login.oauthAccount) ? login.oauthAccount : null
    return account ? stringField(account, 'accountUuid') : null
  } catch {
    return null
  }
}

async function readOrcaLogins(dataRoot: string): Promise<Map<string, string>> {
  const root = join(dataRoot, 'claude-profiles')
  const out = new Map<string, string>()
  let folders: string[] = []
  try {
    folders = (await readdir(root, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory() && /^[a-zA-Z0-9_-]+$/.test(entry.name))
      .map((entry) => entry.name)
  } catch {
    return out
  }
  for (const folder of folders) {
    const accountId = await readLoginAccountId(join(root, folder, 'home', '.claude.json'))
    if (accountId) {
      out.set(folder, accountId)
    }
  }
  return out
}

/** Each profile's account, run as Claude Code's own login when that is the same account, else as
 *  the Orca account folder signed in to it. A profile with neither is left out. */
function loginsByProfile(
  accountByProfile: ReadonlyMap<string, string>,
  systemAccount: string | null,
  orcaLogins: ReadonlyMap<string, string>,
  dataRoot: string
): Record<string, ClaudeDesktopProfileLogin> {
  const out: Record<string, ClaudeDesktopProfileLogin> = {}
  for (const [profileId, accountId] of accountByProfile) {
    if (accountId === systemAccount) {
      out[profileId] = { kind: 'system-default' }
      continue
    }
    for (const [orcaAccountId, loginAccountId] of orcaLogins) {
      if (loginAccountId === accountId) {
        out[profileId] = {
          kind: 'config-dir',
          configDir: join(dataRoot, 'claude-profiles', orcaAccountId, 'home')
        }
        break
      }
    }
  }
  return out
}

export async function readClaudeDesktopProfileNames(
  dataRoot: string | null = hasAppEnvironment() ? getAppEnvironment().getPath('userData') : null
): Promise<ClaudeDesktopProfileNames> {
  const profiles = await listClaudeDesktopProfiles()
  if (profiles.length < 2 || !dataRoot) {
    return EMPTY_CLAUDE_DESKTOP_PROFILE_NAMES
  }
  const profileByAccount = new Map<string, string>()
  const accountByProfile = new Map<string, string>()
  for (const profile of profiles) {
    const accountId = (await readSignedIn(profile.id)).accountId
    if (accountId) {
      accountByProfile.set(profile.id, accountId)
    }
    if (accountId && !profileByAccount.has(accountId)) {
      profileByAccount.set(accountId, profile.label)
    }
  }
  const configDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
  const systemAccount =
    (await readLoginAccountId(join(homedir(), '.claude.json'))) ??
    (await readLoginAccountId(join(configDir, '.claude.json')))
  const byAccountId: Record<string, string> = {}
  const orcaLogins = await readOrcaLogins(dataRoot)
  for (const [orcaAccountId, accountId] of orcaLogins) {
    const label = profileByAccount.get(accountId)
    if (label) {
      byAccountId[orcaAccountId] = label
    }
  }
  return {
    systemDefault: systemAccount ? (profileByAccount.get(systemAccount) ?? null) : null,
    byAccountId,
    loginByProfileId: loginsByProfile(accountByProfile, systemAccount, orcaLogins, dataRoot)
  }
}
