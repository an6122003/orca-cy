import { expect, it } from 'vitest'
import { aiVaultSessionAt } from '../../../../../shared/ai-vault/session-display/ai-vault-session-test-fixture'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { filterSessionGroups, shortProfileLabels } from './sidebar-profile-filter'
import type { SidebarSessionsGroup } from './sidebar-sessions-groups'

function session(id: string): AiVaultSession {
  return { ...aiVaultSessionAt('/w/app'), id, sessionId: id }
}

const groups: SidebarSessionsGroup[] = [
  {
    key: 'app',
    label: 'app',
    sessions: [session('a'), session('b'), session('parent')],
    children: new Map([['parent', [session('child'), session('other-child')]]]),
    count: 5
  },
  { key: 'web', label: 'web', sessions: [session('c')], children: new Map(), count: 1 }
]

it('keeps one profile’s rows, a parent with a kept sub-session, and drops emptied groups', () => {
  const kept = new Set(['b', 'child'])
  const result = filterSessionGroups(groups, (row) => kept.has(row.sessionId))
  expect(result.map((group) => group.key)).toEqual(['app'])
  expect(result[0].sessions.map((row) => row.sessionId)).toEqual(['b', 'parent'])
  expect(result[0].children.get('parent')?.map((row) => row.sessionId)).toEqual(['child'])
  expect(result[0].count).toBe(3)
})

it('drops the first word every profile name shares', () => {
  expect(shortProfileLabels(['Claude Original', 'Claude Second', 'Claude Work'])).toEqual([
    'Original',
    'Second',
    'Work'
  ])
  expect(shortProfileLabels(['Claude', 'Claude Second'])).toEqual(['Claude', 'Second'])
  expect(shortProfileLabels(['Claude', 'Work account'])).toEqual(['Claude', 'Work account'])
})
