import { expect, it } from 'vitest'
import { cloudOfProfile, groupsOfProfile } from './sessions-profile-filter'
import type { MobileSessionsViewRow } from './sessions-view-operations'

function row(id: string, profileIds: string[] | undefined, nested = false): MobileSessionsViewRow {
  return {
    id,
    title: id,
    agent: 'claude',
    appLabel: 'Claude',
    updatedAt: null,
    state: null,
    statusLine: null,
    nested,
    chat: null,
    resume: null,
    ...(profileIds ? { profileIds } : {})
  }
}

const GROUPS = [
  {
    key: 'app',
    label: 'app',
    rows: [
      row('a', ['one']),
      row('b', ['two']),
      row('b-child', ['one'], true),
      row('c', ['two']),
      row('c-child', ['two'], true)
    ]
  },
  { key: 'other', label: 'other', rows: [row('d', ['two'])] }
]

it('keeps one profile’s rows, and a parent while one of its sub-sessions is kept', () => {
  expect(groupsOfProfile(GROUPS, 'one').map((group) => group.rows.map((r) => r.id))).toEqual([
    ['a', 'b', 'b-child']
  ])
  expect(groupsOfProfile(GROUPS, 'two').map((group) => group.rows.map((r) => r.id))).toEqual([
    ['b', 'c', 'c-child'],
    ['d']
  ])
})

it('shows everything for every profile, and keeps rows an older computer sent untagged', () => {
  expect(groupsOfProfile(GROUPS, null)).toEqual(GROUPS)
  const untagged = [{ key: 'x', label: 'x', rows: [row('e', undefined)] }]
  expect(groupsOfProfile(untagged, 'one')).toEqual(untagged)
})

it('shows only the chosen profile’s cloud section', () => {
  const profiles = [
    { id: 'one', label: 'One', problem: null, sessions: [] },
    { id: 'two', label: 'Two', problem: null, sessions: [] }
  ]
  expect(cloudOfProfile(profiles, 'two').map((profile) => profile.id)).toEqual(['two'])
  expect(cloudOfProfile(profiles, null)).toHaveLength(2)
})
