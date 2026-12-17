import { describe, expect, it } from 'vitest'
import { aiVaultSessionAt } from '../../../../../shared/ai-vault/session-display/ai-vault-session-test-fixture'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { accountProfileId } from './sidebar-session-account-profile'

const logins = {
  Claude: { kind: 'system-default' as const },
  'Claude-Second': {
    kind: 'config-dir' as const,
    configDir: '/Users/me/Library/Application Support/orca/claude-profiles/abc/home'
  }
}

function session(overrides: Partial<AiVaultSession>): AiVaultSession {
  return { ...aiVaultSessionAt('/w/app'), agent: 'claude', accountHome: null, ...overrides }
}

describe('accountProfileId', () => {
  it('puts a chat on Claude Code’s own login under the System default profile', () => {
    expect(accountProfileId(session({}), logins)).toBe('Claude')
  })

  it('puts a chat on one of Orca’s accounts under the profile signed in to it', () => {
    const home = {
      variable: 'CLAUDE_CONFIG_DIR',
      path: '/Users/me/Library/Application Support/orca/claude-profiles/abc/home/'
    }
    expect(accountProfileId(session({ accountHome: home }), logins)).toBe('Claude-Second')
  })

  it('leaves other agents and unknown accounts out', () => {
    expect(accountProfileId(session({ agent: 'codex' }), logins)).toBeNull()
    const home = { variable: 'CLAUDE_CONFIG_DIR', path: '/elsewhere' }
    expect(accountProfileId(session({ accountHome: home }), logins)).toBeNull()
  })
})
