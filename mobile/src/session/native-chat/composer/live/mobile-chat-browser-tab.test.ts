import { describe, expect, it } from 'vitest'
import type { MobileBrowserTab, MobileSessionTab } from '../../../tabs/mobile-session-tabs'
import { mobileBrowserTabHost, selectMobileChatBrowserTab } from './mobile-chat-browser-tab'

function page(id: string, fields: Partial<MobileBrowserTab> = {}): MobileBrowserTab {
  return {
    type: 'browser',
    id,
    title: `Page ${id}`,
    browserWorkspaceId: id,
    browserPageId: id,
    url: `https://${id}.example.com/`,
    loading: false,
    canGoBack: false,
    canGoForward: false,
    isActive: false,
    ...fields
  }
}

const chat: MobileSessionTab = {
  type: 'agent-session',
  id: 'chat-tab',
  title: 'Claude',
  sessionId: 'chat-a',
  agent: 'claude',
  isActive: true
}

describe('selectMobileChatBrowserTab', () => {
  it('shows nothing for a chat whose agent drove no tab', () => {
    const tabs = [chat, page('one'), page('two', { agentSessionId: 'chat-b', agentDriving: true })]
    expect(selectMobileChatBrowserTab(tabs, 'chat-a')).toBeNull()
  })

  it('shows nothing without a structured chat session', () => {
    expect(selectMobileChatBrowserTab([page('one', { agentSessionId: 'chat-a' })], null)).toBeNull()
  })

  it("never shows another chat's tab, even one its agent drives now", () => {
    const tabs = [
      page('mine', { agentSessionId: 'chat-a' }),
      page('theirs', { agentSessionId: 'chat-b', agentDriving: true })
    ]
    expect(selectMobileChatBrowserTab(tabs, 'chat-a')?.id).toBe('mine')
  })

  it('prefers the tab the agent drives now', () => {
    const tabs = [
      chat,
      page('earlier', { agentSessionId: 'chat-a' }),
      page('now', { agentSessionId: 'chat-a', agentDriving: true })
    ]
    expect(selectMobileChatBrowserTab(tabs, 'chat-a', 'earlier')?.id).toBe('now')
  })

  it('falls back to the tab last seen driven, else the first', () => {
    const tabs = [
      page('first', { agentSessionId: 'chat-a' }),
      page('last', { agentSessionId: 'chat-a' })
    ]
    expect(selectMobileChatBrowserTab(tabs, 'chat-a', 'last')?.id).toBe('last')
    expect(selectMobileChatBrowserTab(tabs, 'chat-a', 'closed-tab')?.id).toBe('first')
    expect(selectMobileChatBrowserTab(tabs, 'chat-a')?.id).toBe('first')
  })

  it('returns the tab row itself, so opening it switches to that very tab', () => {
    const tab = page('one', { agentSessionId: 'chat-a', agentDriving: true })
    expect(selectMobileChatBrowserTab([chat, tab], 'chat-a')).toBe(tab)
  })
})

describe('mobileBrowserTabHost', () => {
  it("names a web page's site without www", () => {
    expect(mobileBrowserTabHost('https://appstoreconnect.apple.com/apps/1/')).toBe(
      'appstoreconnect.apple.com'
    )
    expect(mobileBrowserTabHost('http://www.example.com:8080/a')).toBe('example.com')
  })

  it('names no site for blank, local file or unreadable addresses', () => {
    expect(mobileBrowserTabHost('about:blank')).toBe('')
    expect(mobileBrowserTabHost('file:///Users/me/index.html')).toBe('')
    expect(mobileBrowserTabHost('not a url')).toBe('')
  })
})
