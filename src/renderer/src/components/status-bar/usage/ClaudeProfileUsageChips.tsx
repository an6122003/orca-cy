// With several Claude Desktop profiles, the bar shows a meter for each profile's account, each
// named after its profile, instead of only the account Orca launches with.

import React, { useEffect } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import {
  claudeProfileNameForUsage,
  hasClaudeDesktopProfileNames,
  useClaudeDesktopProfileNames
} from '../accounts/claude-desktop-profile-names'
import { ProviderSegment, type ProviderSegmentProps } from './StatusBarProviderSegment'

function ProfileName({ name }: { name: string }): React.JSX.Element {
  return <span className="text-muted-foreground">{name}</span>
}

export function ClaudeProfileUsageChips({
  primary,
  enabled,
  segment
}: {
  /** The bar's own chip for the account Orca launches with. */
  primary: React.ReactNode
  /** Off for a remote machine's usage: the profiles are this computer's. */
  enabled: boolean
  segment: Omit<ProviderSegmentProps, 'p'>
}): React.JSX.Element {
  const names = useClaudeDesktopProfileNames()
  const shown = enabled && hasClaudeDesktopProfileNames(names)
  const activeId = useAppStoreKey('settings', (settings) =>
    settings
      ? (settings.activeClaudeManagedAccountIdsByRuntime?.host ??
        settings.activeClaudeManagedAccountId ??
        null)
      : null
  )
  const inactive = useAppStoreKey('rateLimits', (rateLimits) =>
    shown ? rateLimits.inactiveClaudeAccounts : null
  )
  useEffect(() => {
    if (shown) {
      void appStoreActions.fetchInactiveClaudeAccountUsage()
    }
  }, [shown])
  if (!shown) {
    return <>{primary}</>
  }
  const activeName = claudeProfileNameForUsage(names, activeId)
  const others = (inactive ?? []).flatMap((usage) => {
    const name = claudeProfileNameForUsage(names, usage.accountId)
    return name && usage.rateLimits && name !== activeName ? [{ name, usage }] : []
  })
  return (
    <>
      <span className="inline-flex items-center gap-1.5">
        {activeName ? <ProfileName name={activeName} /> : null}
        {primary}
      </span>
      {others.map(({ name, usage }) => (
        <span key={usage.accountId} className="inline-flex items-center gap-1.5" title={name}>
          <ProfileName name={name} />
          <ProviderSegment {...segment} p={usage.rateLimits} />
        </span>
      ))}
    </>
  )
}
