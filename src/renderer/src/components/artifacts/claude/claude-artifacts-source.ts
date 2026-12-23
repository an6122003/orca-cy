import { useMemo } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useClaudeDesktopProfileNames } from '@/components/status-bar/accounts/claude-desktop-profile-names'
import type { ClaudeArtifactAccount } from '@/components/native-chat/tools/artifacts/claude-artifact-browser'
import { claudeArtifactAccount } from '@/components/native-chat/tools/artifacts/use-claude-artifact-account'

export const CLAUDE_ARTIFACTS_URL = 'https://claude.ai/artifacts'

export type ArtifactsSource = 'orca' | 'claude'

const SOURCE_KEY = 'orca.artifacts.source'
const ACCOUNT_KEY = 'orca.artifacts.claudeAccount'

export function readArtifactsSource(): ArtifactsSource {
  return localStorage.getItem(SOURCE_KEY) === 'claude' ? 'claude' : 'orca'
}

export function saveArtifactsSource(source: ArtifactsSource): void {
  localStorage.setItem(SOURCE_KEY, source)
}

export function readClaudeArtifactsAccountKey(): string | null {
  return localStorage.getItem(ACCOUNT_KEY)
}

export function saveClaudeArtifactsAccountKey(key: string): void {
  localStorage.setItem(ACCOUNT_KEY, key)
}

/** This computer's Claude accounts, each opening claude.ai in the browser profile its chats use. */
export function useClaudeArtifactAccounts(): ClaudeArtifactAccount[] {
  const managed = useAppStoreKey('settings', (settings) => settings?.claudeManagedAccounts)
  const names = useClaudeDesktopProfileNames(managed)
  return useMemo(
    () => [
      claudeArtifactAccount(null, null, names),
      ...(managed ?? [])
        .filter((account) => account.managedAuthRuntime !== 'wsl')
        .map((account) => claudeArtifactAccount(account.id, account.email, names))
    ],
    [managed, names]
  )
}
