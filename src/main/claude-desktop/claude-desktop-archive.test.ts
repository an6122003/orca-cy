import { expect, it } from 'vitest'
import { recordIsForSession, withArchivedId } from './claude-desktop-archive'

const ID = '0b6f2c1e-1111-4222-8333-944455556666'

it('matches a record by its current or an earlier Claude Code id', () => {
  expect(recordIsForSession({ cliSessionId: ID }, ID.toUpperCase())).toBe(true)
  expect(recordIsForSession({ cliSessionId: 'x', previousCliSessionIds: [ID] }, ID)).toBe(true)
  expect(recordIsForSession({ cliSessionId: 'x' }, ID)).toBe(false)
  expect(recordIsForSession(null, ID)).toBe(false)
})

it('adds an id to the archive index once, keeping its other fields', () => {
  expect(withArchivedId('{"v":1,"archived":["local_a"]}', 'local_b')).toBe(
    '{"v":1,"archived":["local_a","local_b"]}'
  )
  expect(withArchivedId('{"v":1,"archived":["local_a"]}', 'local_a')).toBe(null)
  expect(withArchivedId(null, 'local_a')).toBe('{"v":1,"archived":["local_a"]}')
  expect(withArchivedId('not json', 'local_a')).toBe(null)
})
