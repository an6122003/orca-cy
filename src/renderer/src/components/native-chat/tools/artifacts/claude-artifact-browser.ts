// Opens claude.ai artifact pages in Orca's browser, in a browser profile kept for the chat's Claude
// account, so each page is seen signed in as the account that published it. Orca never copies a
// login: the person signs in to claude.ai once in each profile, and its cookies stay there.

import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import {
  focusHttpLinkPage,
  openLocalHttpLinkTab,
  showWorkspaceTabs
} from '@/lib/browser/navigation/http-link-browser-placement'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'
import type { BrowserSessionProfile } from '../../../../../../shared/browser/workspaces/browser-workspace-types'

/** Which Claude account a chat runs as: `key` is the managed account id, or "system"; `label`
 *  names its browser profile; `who` names the account. */
export type ClaudeArtifactAccount = { key: string; label: string; who: string }

const SAVED_PROFILES_KEY = 'orca.claudeArtifacts.browserProfiles'
const pending = new Map<string, Promise<BrowserSessionProfile | null>>()

function readSavedProfiles(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SAVED_PROFILES_KEY) ?? '{}')
    if (!parsed || typeof parsed !== 'object') {
      return {}
    }
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string'
      )
    )
  } catch {
    return {}
  }
}

function saveProfile(accountKey: string, profileId: string): void {
  localStorage.setItem(
    SAVED_PROFILES_KEY,
    JSON.stringify({ ...readSavedProfiles(), [accountKey]: profileId })
  )
}

async function findOrCreateProfile(
  account: ClaudeArtifactAccount
): Promise<BrowserSessionProfile | null> {
  const store = useAppStore.getState()
  await store.fetchBrowserSessionProfiles(LOCAL_EXECUTION_HOST_ID)
  const profiles =
    useAppStore.getState().browserSessionProfilesByHostId[LOCAL_EXECUTION_HOST_ID] ?? []
  const savedId = readSavedProfiles()[account.key]
  const saved = profiles.find((profile) => profile.id === savedId)
  if (saved) {
    return saved
  }
  // Its own cookie jar, so this account's claude.ai sign-in never mixes with another's.
  const created = await store.createBrowserSessionProfile(
    'isolated',
    account.label,
    LOCAL_EXECUTION_HOST_ID
  )
  if (created) {
    saveProfile(account.key, created.id)
  }
  return created
}

/** The account's browser profile when one was made already; never makes one. */
export async function existingClaudeArtifactBrowserProfile(
  accountKey: ClaudeArtifactAccount['key']
): Promise<BrowserSessionProfile | null> {
  const savedId = readSavedProfiles()[accountKey]
  if (!savedId) {
    return null
  }
  await useAppStore.getState().fetchBrowserSessionProfiles(LOCAL_EXECUTION_HOST_ID)
  const profiles =
    useAppStore.getState().browserSessionProfilesByHostId[LOCAL_EXECUTION_HOST_ID] ?? []
  return profiles.find((profile) => profile.id === savedId) ?? null
}

/** The account's browser profile, made on first use; one request at a time per account. */
export function claudeArtifactBrowserProfile(
  account: ClaudeArtifactAccount
): Promise<BrowserSessionProfile | null> {
  const running = pending.get(account.key)
  if (running) {
    return running
  }
  const request = findOrCreateProfile(account).finally(() => pending.delete(account.key))
  pending.set(account.key, request)
  return request
}

function findOpenArtifactTab(
  state: AppState,
  worktreeId: string,
  profileId: string,
  url: string
): { id: string; activePageId?: string | null } | undefined {
  return (state.browserTabsByWorktree[worktreeId] ?? []).find(
    (tab) =>
      tab.sessionProfileId === profileId &&
      (state.browserPagesByWorkspace[tab.id] ?? []).some((page) => page.url.startsWith(url))
  )
}

/** Shows a claude.ai page (an artifact, Claude on the web) beside the chat, or its open tab, in
 *  the account's profile; false when no profile could be made. */
export async function openClaudeWebPage(
  url: string,
  worktreeId: string,
  account: ClaudeArtifactAccount
): Promise<boolean> {
  const profile = await claudeArtifactBrowserProfile(account)
  if (!profile) {
    return false
  }
  const state = useAppStore.getState()
  const open = findOpenArtifactTab(state, worktreeId, profile.id, url)
  if (open) {
    state.setActiveBrowserTab(open.id, worktreeId)
    showWorkspaceTabs(state, worktreeId)
    focusHttpLinkPage(open.activePageId)
    return true
  }
  openLocalHttpLinkTab(
    {
      ...state,
      createBrowserTab: (tabWorktreeId, tabUrl, options) =>
        state.createBrowserTab(tabWorktreeId, tabUrl, {
          ...options,
          sessionProfileId: profile.id,
          sessionPartition: profile.partition,
          browserRuntimeEnvironmentId: null
        })
    },
    worktreeId,
    url
  )
  return true
}
