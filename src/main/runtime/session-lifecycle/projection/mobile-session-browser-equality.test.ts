import { describe, expect, it } from 'vitest'
import type { RuntimeMobileSessionBrowserTab } from '../../../../shared/remote-runtime/session-graph/runtime-mobile-session-tab-contracts'
import { headlessBrowserTabsUnchanged } from './mobile-session-browser-equality'

function row(fields: Partial<RuntimeMobileSessionBrowserTab> = {}): RuntimeMobileSessionBrowserTab {
  return {
    type: 'browser',
    id: 'page-1',
    title: 'App Store Connect',
    browserWorkspaceId: 'page-1',
    browserPageId: 'page-1',
    url: 'https://appstoreconnect.apple.com/',
    loading: false,
    canGoBack: false,
    canGoForward: false,
    faviconUrl: null,
    isActive: true,
    ...fields
  }
}

describe('headlessBrowserTabsUnchanged', () => {
  it('holds rows whose agent fields match', () => {
    const fields = { agentDriving: true as const, agentSessionId: 'chat-a' }
    expect(headlessBrowserTabsUnchanged([row(fields)], [row(fields)])).toBe(true)
  })

  it('republishes when the agent mark starts or ends', () => {
    expect(headlessBrowserTabsUnchanged([row({ agentDriving: true })], [row()])).toBe(false)
    expect(headlessBrowserTabsUnchanged([row()], [row({ agentDriving: true })])).toBe(false)
  })

  it('republishes when another chat drives the page, or none names it', () => {
    const driving = { agentDriving: true as const }
    expect(
      headlessBrowserTabsUnchanged(
        [row({ ...driving, agentSessionId: 'chat-b' })],
        [row({ ...driving, agentSessionId: 'chat-a' })]
      )
    ).toBe(false)
    expect(
      headlessBrowserTabsUnchanged([row(driving)], [row({ ...driving, agentSessionId: 'chat-a' })])
    ).toBe(false)
  })
})
