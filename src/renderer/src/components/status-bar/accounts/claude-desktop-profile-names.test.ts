import { expect, it } from 'vitest'
import {
  claudeProfileNameForUsage,
  withClaudeDesktopProfileNames
} from './claude-desktop-profile-names'
import { EMPTY_CLAUDE_DESKTOP_PROFILE_NAMES } from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import type { ClaudeStatusSwitchGroup } from './status-bar-runtime-targets'

const host = { runtime: 'host' as const, wslDistro: null }

const groups: ClaudeStatusSwitchGroup[] = [
  {
    key: 'host',
    label: 'This Mac',
    runtimeTarget: host,
    targets: [
      { id: null, label: 'System default', active: true, runtimeTarget: host },
      {
        id: 'acct-2',
        label: 'two@example.com',
        detail: 'Team',
        active: false,
        runtimeTarget: host
      },
      { id: 'acct-3', label: 'three@example.com', active: false, runtimeTarget: host }
    ]
  }
]

const names = {
  systemDefault: 'Claude',
  byAccountId: { 'acct-2': 'Claude Second' },
  loginByProfileId: {}
}

it('names each login after the Desktop profile signed in to its account', () => {
  const [group] = withClaudeDesktopProfileNames(groups, names)
  expect(group.targets.map((target) => [target.label, target.detail])).toEqual([
    ['Claude', 'System default'],
    ['Claude Second', 'two@example.com · Team'],
    ['three@example.com', undefined]
  ])
})

it('leaves the rows alone without several Desktop profiles', () => {
  expect(withClaudeDesktopProfileNames(groups, EMPTY_CLAUDE_DESKTOP_PROFILE_NAMES)).toBe(groups)
})

it('finds the profile of a usage reading, the System default by its reserved id', () => {
  expect(claudeProfileNameForUsage(names, 'claude-system-default')).toBe('Claude')
  expect(claudeProfileNameForUsage(names, null)).toBe('Claude')
  expect(claudeProfileNameForUsage(names, 'acct-2')).toBe('Claude Second')
  expect(claudeProfileNameForUsage(names, 'acct-3')).toBeNull()
})
