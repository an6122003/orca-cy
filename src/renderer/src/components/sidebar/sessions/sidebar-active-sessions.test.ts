import { expect, it } from 'vitest'
import { aiVaultSessionAt } from '../../../../../shared/ai-vault/session-display/ai-vault-session-test-fixture'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { SIDEBAR_SESSIONS_PINNED_KEY, type SidebarSessionsGroup } from './sidebar-sessions-groups'
import { activeSessionsFirst, sessionActivity } from './sidebar-active-sessions'

function row(id: string): AiVaultSession {
  return { ...aiVaultSessionAt('/w/app'), id, sessionId: id }
}

function group(
  key: string,
  sessions: AiVaultSession[],
  children: [string, AiVaultSession[]][] = []
): SidebarSessionsGroup {
  return { key, label: key, sessions, children: new Map(children), count: sessions.length }
}

const ids = (groups: SidebarSessionsGroup[]): [string, string[]][] =>
  groups.map((entry) => [entry.key, entry.sessions.map((session) => session.id)])

it('puts working and needs-you rows, and their folders, first under Pinned', () => {
  const active = new Set(['b2', 'child'])
  const out = activeSessionsFirst(
    [
      group(SIDEBAR_SESSIONS_PINNED_KEY, [row('p1')]),
      group('a', [row('a1'), row('a2')]),
      group('b', [row('b1'), row('b2'), row('b3')]),
      group('c', [row('c1'), row('c2')], [['c2', [row('other'), row('child')]]])
    ],
    (session) => active.has(session.id)
  )
  expect(ids(out)).toEqual([
    [SIDEBAR_SESSIONS_PINNED_KEY, ['p1']],
    ['b', ['b2', 'b1', 'b3']],
    ['c', ['c2', 'c1']],
    ['a', ['a1', 'a2']]
  ])
  expect(out[2].children.get('c2')?.map((session) => session.id)).toEqual(['child', 'other'])
})

it('reads activity from a row: needs-you over working', () => {
  expect(sessionActivity({ attention: 'needs-you', state: 'working' })).toBe('needs-you')
  expect(sessionActivity({ attention: null, state: 'working' })).toBe('working')
  expect(sessionActivity({ attention: 'reply', state: 'done' })).toBeNull()
})
