import { useMemo } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { translate } from '@/i18n/i18n'
import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import type { ClaudeDesktopProfileNames } from '../../../../../../shared/claude-desktop/claude-desktop-session-types'
import {
  claudeProfileNameForUsage,
  useClaudeDesktopProfileNames
} from '../../../status-bar/accounts/claude-desktop-profile-names'
import type { NativeChatVisualOwner } from '../../media/visuals/native-chat-visual-owner'
import type { ClaudeArtifactAccount } from './claude-artifact-browser'

/** The managed account local Claude chats run as: they follow this host's selection (null = System default). */
export function claudeChatAccountId(settings: GlobalSettings | null | undefined): string | null {
  return (
    settings?.activeClaudeManagedAccountIdsByRuntime?.host ??
    settings?.activeClaudeManagedAccountId ??
    null
  )
}

/** Names the account after its Claude Desktop profile, else its email. */
export function claudeArtifactAccount(
  accountId: string | null,
  email: string | null,
  names: ClaudeDesktopProfileNames
): ClaudeArtifactAccount {
  const who =
    claudeProfileNameForUsage(names, accountId) ??
    email ??
    translate('components.native-chat.claudeArtifact.systemAccount', 'Claude (System default)')
  return {
    key: accountId ?? 'system',
    label: translate(
      'components.native-chat.claudeArtifact.profileLabel',
      '{{account}} · claude.ai',
      {
        account: who
      }
    ),
    who
  }
}

export function claudeArtifactAccountFromSettings(
  settings: GlobalSettings | null | undefined,
  names: ClaudeDesktopProfileNames
): ClaudeArtifactAccount {
  const accountId = claudeChatAccountId(settings)
  const email = accountId
    ? (settings?.claudeManagedAccounts?.find((account) => account.id === accountId)?.email ?? null)
    : null
  return claudeArtifactAccount(accountId, email, names)
}

/** The Claude account a chat's artifacts open as; null for chats on another computer. */
export function useClaudeArtifactAccount(
  owner: NativeChatVisualOwner | null
): ClaudeArtifactAccount | null {
  const isLocal = owner?.target.kind === 'local'
  const accountId = useAppStoreKey('settings', (settings) =>
    isLocal ? claudeChatAccountId(settings) : null
  )
  const email = useAppStoreKey('settings', (settings) =>
    accountId
      ? (settings?.claudeManagedAccounts?.find((account) => account.id === accountId)?.email ??
        null)
      : null
  )
  const names = useClaudeDesktopProfileNames()
  return useMemo(
    () => (isLocal ? claudeArtifactAccount(accountId, email, names) : null),
    [accountId, email, isLocal, names]
  )
}
