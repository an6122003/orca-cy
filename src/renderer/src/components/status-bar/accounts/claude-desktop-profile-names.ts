// Names Orca's Claude logins after the Claude Desktop profile signed in to the same account
// ("Claude", "Claude Second"), so someone running several Desktop profiles can tell them apart.

import { useEffect, useState } from 'react'
import { translate } from '@/i18n/i18n'
import {
  EMPTY_CLAUDE_DESKTOP_PROFILE_NAMES,
  type ClaudeDesktopProfileNames
} from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import { HOST_SYSTEM_DEFAULT_USAGE_IDS } from '../../../../../shared/agent-accounts/host-system-default-usage'
import type { ClaudeStatusSwitchGroup } from './status-bar-runtime-targets'

let cached: ClaudeDesktopProfileNames = EMPTY_CLAUDE_DESKTOP_PROFILE_NAMES
let loading = false
const listeners = new Set<(names: ClaudeDesktopProfileNames) => void>()

function load(): void {
  const read = window.api?.sessionLinks?.getClaudeDesktopProfileNames
  if (loading || !read) {
    return
  }
  loading = true
  void read()
    .catch(() => EMPTY_CLAUDE_DESKTOP_PROFILE_NAMES)
    .then((names) => {
      loading = false
      cached = names
      for (const listener of listeners) {
        listener(names)
      }
    })
}

/** The names last read, for code outside React (they load with the first hook that asks). */
export function currentClaudeDesktopProfileNames(): ClaudeDesktopProfileNames {
  load()
  return cached
}

/** Reads again whenever `reloadKey` changes, e.g. when the account list or menu changes. */
export function useClaudeDesktopProfileNames(reloadKey?: unknown): ClaudeDesktopProfileNames {
  const [names, setNames] = useState(cached)
  useEffect(() => {
    listeners.add(setNames)
    load()
    return () => {
      listeners.delete(setNames)
    }
  }, [reloadKey])
  return names
}

export function hasClaudeDesktopProfileNames(names: ClaudeDesktopProfileNames): boolean {
  return names.systemDefault !== null || Object.keys(names.byAccountId).length > 0
}

/** The profile an account's usage reading belongs to; the System default has a reserved id. */
export function claudeProfileNameForUsage(
  names: ClaudeDesktopProfileNames,
  accountId: string | null
): string | null {
  if (accountId === null || accountId === HOST_SYSTEM_DEFAULT_USAGE_IDS.claude) {
    return names.systemDefault
  }
  return names.byAccountId[accountId] ?? null
}

/** Leads each host row with its profile; the email (or the user's name for it) moves to the detail. */
export function withClaudeDesktopProfileNames(
  groups: ClaudeStatusSwitchGroup[],
  names: ClaudeDesktopProfileNames
): ClaudeStatusSwitchGroup[] {
  if (!hasClaudeDesktopProfileNames(names)) {
    return groups
  }
  const systemLabel = translate('auto.components.status.bar.StatusBar.c676918adc', 'System default')
  return groups.map((group) =>
    group.runtimeTarget.runtime !== 'host'
      ? group
      : {
          ...group,
          targets: group.targets.map((target) => {
            const profile = target.id === null ? names.systemDefault : names.byAccountId[target.id]
            if (!profile) {
              return target
            }
            const was = target.id === null ? systemLabel : target.label
            return {
              ...target,
              label: profile,
              detail: [was, target.detail].filter(Boolean).join(' · ')
            }
          })
        }
  )
}

/** Names switch groups after this computer's Desktop profiles; a remote owner's groups stay as they are. */
export function useClaudeDesktopProfileGroups(
  reloadKey: unknown,
  local: boolean
): (groups: ClaudeStatusSwitchGroup[]) => ClaudeStatusSwitchGroup[] {
  const names = useClaudeDesktopProfileNames(reloadKey)
  return (groups) => (local ? withClaudeDesktopProfileNames(groups, names) : groups)
}
