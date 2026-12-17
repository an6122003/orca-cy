import { expect, it } from 'vitest'
import {
  mergeTerminalListWithKnownRecords,
  mobileSessionTabsEqual
} from './mobile-terminal-records'

it('keeps each split pane its session title when terminal.list repeats the tab name', () => {
  const listed = ['a', 'b', 'c'].map((handle) => ({
    handle,
    title: 'My split',
    isActive: handle === 'a'
  }))
  const sessionTabs = [
    {
      type: 'terminal' as const,
      id: 't::a',
      title: 'Fix git fetch maintenance lock',
      terminal: 'a',
      isActive: true
    },
    {
      type: 'terminal' as const,
      id: 't::b',
      title: 'Review PR #55199 CI failures',
      terminal: 'b',
      isActive: false
    },
    { type: 'terminal' as const, id: 't::c', title: 'pnpm dev', terminal: 'c', isActive: false }
  ]
  const orphan = { handle: 'orphan', title: 'zsh', isActive: false }
  const merged = mergeTerminalListWithKnownRecords([...listed, orphan], [], sessionTabs)
  expect(merged.map((terminal) => terminal.title)).toEqual([
    'Fix git fetch maintenance lock',
    'Review PR #55199 CI failures',
    'pnpm dev',
    'zsh'
  ])
})

const browserTab = {
  type: 'browser' as const,
  id: 'page-1',
  title: 'App Store Connect',
  browserWorkspaceId: 'page-1',
  browserPageId: 'page-1',
  url: 'https://appstoreconnect.apple.com/',
  loading: false,
  canGoBack: false,
  canGoForward: false,
  isActive: false
}

it('takes a browser tab whose agent mark starts or ends', () => {
  const driven = { ...browserTab, agentDriving: true as const, agentSessionId: 'chat-a' }
  expect(mobileSessionTabsEqual([driven], [{ ...driven }])).toBe(true)
  expect(mobileSessionTabsEqual([driven], [{ ...browserTab, agentSessionId: 'chat-a' }])).toBe(
    false
  )
  expect(mobileSessionTabsEqual([{ ...browserTab, agentSessionId: 'chat-a' }], [driven])).toBe(
    false
  )
})

it('takes a browser tab another chat drives', () => {
  expect(
    mobileSessionTabsEqual(
      [{ ...browserTab, agentSessionId: 'chat-b' }],
      [{ ...browserTab, agentSessionId: 'chat-a' }]
    )
  ).toBe(false)
  expect(mobileSessionTabsEqual([browserTab], [{ ...browserTab, agentSessionId: 'chat-a' }])).toBe(
    false
  )
})
