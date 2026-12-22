import { describe, expect, it } from 'vitest'
import type { MobileSessionTab } from './mobile-session-tabs'
import { mobileSessionTabReturnTarget } from './mobile-session-tab-return'

const chat: MobileSessionTab = {
  type: 'agent-session',
  id: 'agent-session:chat-a',
  title: 'Chat',
  sessionId: 'chat-a',
  agent: 'claude',
  isActive: false
}
const page: MobileSessionTab = {
  type: 'browser',
  id: 'page-1',
  title: 'App Store Connect',
  browserWorkspaceId: 'page-1',
  browserPageId: 'page-1',
  url: 'https://appstoreconnect.apple.com/',
  loading: false,
  loadError: null,
  canGoBack: false,
  canGoForward: false,
  isActive: true
}
const opened = { openedTabId: 'page-1', returnTabId: 'agent-session:chat-a' }

describe('mobileSessionTabReturnTarget', () => {
  it('returns to the chat while the tab it opened is shown', () => {
    expect(mobileSessionTabReturnTarget(opened, 'page-1', [chat, page])).toBe(chat)
  })

  it('has no target on any other tab', () => {
    expect(mobileSessionTabReturnTarget(opened, 'agent-session:chat-a', [chat, page])).toBeNull()
    expect(mobileSessionTabReturnTarget(opened, 'terminal-1', [chat, page])).toBeNull()
  })

  it('has no target once the chat is closed', () => {
    expect(mobileSessionTabReturnTarget(opened, 'page-1', [page])).toBeNull()
  })

  it('has no target without a return', () => {
    expect(mobileSessionTabReturnTarget(null, 'page-1', [chat, page])).toBeNull()
  })
})
