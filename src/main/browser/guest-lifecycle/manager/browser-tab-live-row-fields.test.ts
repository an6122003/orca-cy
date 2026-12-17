import { describe, expect, it } from 'vitest'
import type { BrowserLoadError } from '../../../../shared/browser/workspaces/browser-workspace-types'
import {
  readBrowserTabLiveRowFields,
  type BrowserTabLiveRowReads,
  type LiveGuest
} from './browser-tab-live-row-fields'

function guest(fields: { url: string; title?: string; crashed?: boolean; loading?: boolean }) {
  const live: LiveGuest = {
    isDestroyed: () => false,
    isCrashed: () => fields.crashed === true,
    getURL: () => fields.url,
    getTitle: () => fields.title ?? '',
    isLoadingMainFrame: () => fields.loading === true,
    navigationHistory: { canGoBack: () => true, canGoForward: () => false }
  }
  return live
}

function reads(
  loadError: BrowserLoadError | null = null,
  agent: {
    pageIds?: string[]
    fields?: Record<string, ReturnType<BrowserTabLiveRowReads['getBrowserPageAgentRowFields']>>
  } = {}
): BrowserTabLiveRowReads {
  return {
    getPageIdsOfTab: () => agent.pageIds ?? [],
    getBrowserPageLoadError: () => loadError,
    getBrowserPageRemoteTabFaviconUrl: () => 'https://example.com/icon.png',
    getBrowserPageCertificateFailure: () => null,
    getBrowserPageAudioRowFields: () => ({}),
    getBrowserPageAgentRowFields: (pageId) => agent.fields?.[pageId] ?? {},
    isBrowserTabAudioMuted: () => false
  }
}

const read = (live: LiveGuest, error: BrowserLoadError | null = null) =>
  readBrowserTabLiveRowFields(reads(error), () => live, 'tab-1', 'page-1')

describe('readBrowserTabLiveRowFields', () => {
  it('titles a blank page New Tab, as the window does', () => {
    expect(read(guest({ url: 'data:text/html,', title: 'data:text/html,' })).title).toBe('New Tab')
    expect(read(guest({ url: 'about:blank', title: 'about:blank' })).title).toBe('New Tab')
  })

  it('never names chrome-error:// while a failed page reloads', () => {
    const fields = read(guest({ url: 'chrome-error://chromewebdata/', loading: true }))
    expect(fields).not.toHaveProperty('url')
    expect(fields).not.toHaveProperty('title')
    expect(fields.loading).toBe(true)
  })

  it('names a failed page by its requested address and keeps its saved title', () => {
    const error = {
      code: -105,
      description: 'NAME_NOT_RESOLVED',
      validatedUrl: 'https://gone.test/'
    }
    const fields = read(guest({ url: 'chrome-error://chromewebdata/', title: 'x' }), error)
    expect(fields).toMatchObject({ url: 'https://gone.test/', loadError: error })
    expect(fields).not.toHaveProperty('title')
  })

  it('leaves a crashed page its saved row: no page fields, no icon, no cleared error', () => {
    const fields = read(guest({ url: 'https://example.com/', crashed: true }))
    expect(fields).toEqual({ certificateFailure: null })
  })
})

describe('readBrowserTabLiveRowFields agent fields', () => {
  const live = guest({ url: 'https://appstoreconnect.apple.com/', title: 'App Store Connect' })
  const readAgent = (agent: Parameters<typeof reads>[1]) =>
    readBrowserTabLiveRowFields(reads(null, agent), () => live, 'tab-1', 'page-1')

  it('marks a window page an agent drives with the chat whose agent drives it', () => {
    const fields = readAgent({
      fields: { 'page-1': { agentDriving: true, agentSessionId: 'chat-a' } }
    })
    expect(fields).toMatchObject({ agentDriving: true, agentSessionId: 'chat-a' })
  })

  it('keeps naming the chat after the agent mark ends', () => {
    const fields = readAgent({ fields: { 'page-1': { agentSessionId: 'chat-a' } } })
    expect(fields.agentSessionId).toBe('chat-a')
    expect(fields).not.toHaveProperty('agentDriving')
  })

  it('carries neither when no agent drove the page', () => {
    const fields = readAgent({})
    expect(fields).not.toHaveProperty('agentDriving')
    expect(fields).not.toHaveProperty('agentSessionId')
  })

  it("names the driven page's chat over the shown page's older one", () => {
    const fields = readAgent({
      pageIds: ['page-1', 'page-2'],
      fields: {
        'page-1': { agentSessionId: 'chat-old' },
        'page-2': { agentDriving: true, agentSessionId: 'chat-new' }
      }
    })
    expect(fields).toMatchObject({ agentDriving: true, agentSessionId: 'chat-new' })
  })

  it('marks a freed page by its tab when an agent drives another of its pages', () => {
    const fields = readBrowserTabLiveRowFields(
      reads(null, {
        pageIds: ['page-1', 'page-2'],
        fields: { 'page-2': { agentDriving: true, agentSessionId: 'chat-a' } }
      }),
      () => null,
      'tab-1',
      'page-1'
    )
    expect(fields).toEqual({
      certificateFailure: null,
      agentDriving: true,
      agentSessionId: 'chat-a'
    })
  })
})
