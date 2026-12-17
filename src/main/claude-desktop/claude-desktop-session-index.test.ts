import { describe, expect, it } from 'vitest'
import { isListedByDesktop } from './claude-desktop-session-index'

const ACCOUNT = 'account-signed-in'
const ORG = 'org-current'

describe('isListedByDesktop', () => {
  it('keeps only the signed-in account in its current organization', () => {
    const signedIn = { accountId: ACCOUNT, orgId: ORG }
    expect(isListedByDesktop(signedIn, ACCOUNT, ORG)).toBe(true)
    expect(isListedByDesktop(signedIn, ACCOUNT, 'org-other')).toBe(false)
    expect(isListedByDesktop(signedIn, 'account-other', ORG)).toBe(false)
  })

  it('counts every folder when the profile config does not say', () => {
    expect(isListedByDesktop({ accountId: null, orgId: null }, 'any', 'any')).toBe(true)
    expect(isListedByDesktop({ accountId: ACCOUNT, orgId: null }, ACCOUNT, 'any')).toBe(true)
  })
})
