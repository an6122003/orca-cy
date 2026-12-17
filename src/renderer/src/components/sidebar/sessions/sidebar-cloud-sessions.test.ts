import { describe, expect, it } from 'vitest'
import {
  claudeTeleportCommand,
  cloudSessionProfiles,
  cloudTitleMatches,
  orcaClaudeAccountIdForLogin
} from './sidebar-cloud-sessions'

it('runs the teleport picker as the profile account', () => {
  expect(claudeTeleportCommand({ kind: 'system-default' })).toBe(
    'ORCA_CLAUDE_PROFILE_POINTER=/dev/null claude --teleport'
  )
  expect(claudeTeleportCommand({ kind: 'config-dir', configDir: "/a b/it's/home" })).toBe(
    `CLAUDE_CONFIG_DIR='/a b/it'"'"'s/home' claude --teleport`
  )
})

it('offers the chosen profile, or every profile with a login under All', () => {
  const profiles = [
    { id: 'Claude', label: 'Claude' },
    { id: 'Claude-Second', label: 'Claude Second' },
    { id: 'Claude-Third', label: 'Claude Third' }
  ]
  const logins = {
    Claude: { kind: 'system-default' as const },
    'Claude-Second': { kind: 'config-dir' as const, configDir: '/x/home' }
  }
  expect(cloudSessionProfiles(profiles, 'all', logins).map((p) => p.id)).toEqual([
    'Claude',
    'Claude-Second'
  ])
  expect(cloudSessionProfiles(profiles, 'Claude-Second', logins).map((p) => p.id)).toEqual([
    'Claude-Second'
  ])
  expect(cloudSessionProfiles(profiles, 'Claude-Third', logins)).toEqual([])
  // No Claude Desktop: Claude Code's own account.
  expect(cloudSessionProfiles([], 'all', {})).toEqual([
    { id: 'system-default', label: '', login: { kind: 'system-default' } }
  ])
})

it('matches a local title to the picker title, cut or not', () => {
  expect(
    cloudTitleMatches('Campaign Hub  deployment context', 'campaign hub deployment context')
  ).toBe(true)
  expect(cloudTitleMatches('Campaign Hub deployment context', 'Campaign Hub dep…')).toBe(true)
  expect(cloudTitleMatches('Campaign Hub', 'Campaign Hub deployment context')).toBe(false)
  expect(cloudTitleMatches(null, 'x')).toBe(false)
})

describe('opening cloud sessions', () => {
  it("reads the Orca account from a profile's login", () => {
    expect(
      orcaClaudeAccountIdForLogin({
        kind: 'config-dir',
        configDir: '/Users/x/Library/Application Support/orca/claude-profiles/521889a9/home'
      })
    ).toBe('521889a9')
    expect(
      orcaClaudeAccountIdForLogin({
        kind: 'config-dir',
        configDir: 'C:\\Users\\x\\AppData\\Roaming\\orca\\claude-profiles\\521889a9\\home'
      })
    ).toBe('521889a9')
    expect(orcaClaudeAccountIdForLogin({ kind: 'system-default' })).toBe(null)
  })
})
