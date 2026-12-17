import { describe, expect, it } from 'vitest'
import type { BotSessionsFile } from '../../../../src/shared/bots/bot-sessions-file'
import {
  addableBotProjects,
  botProjectSessions,
  botSessionDetail,
  botSessionsById,
  givenSessionRow,
  readBotWorkSessions,
  type BotWorkSession
} from './bot-work-lists'

const HOME = '/Users/me'
const GIVEN_ID = '0b6f2c1e-1111-4222-8333-944455556666'
const formatDate = (iso: string) => `on ${iso.slice(0, 10)}`

function session(overrides: Partial<BotWorkSession>): BotWorkSession {
  return {
    id: 'row-1',
    sessionId: 'aaaaaaaa-1111-4222-8333-944455556666',
    agent: 'claude',
    title: 'Fix the board',
    cwd: '/Users/me/Projects/kanban-app',
    updatedAt: '2026-12-15T09:00:00.000Z',
    ...overrides
  }
}

const ENTRY = { agent: 'claude', id: GIVEN_ID, title: 'Plan the launch' }
const FILE: BotSessionsFile = { folders: ['~/Projects/kanban*'], attached: [ENTRY] }

describe('readBotWorkSessions', () => {
  it('keeps the rows it can read and drops the rest', () => {
    const rows = readBotWorkSessions([
      { ...session({}), filePath: '/tmp/x.jsonl', messageCount: 3 },
      { id: 'broken' },
      { ...session({ id: 'row-2' }), cwd: 7 }
    ])
    expect(rows).toEqual([session({}), session({ id: 'row-2', cwd: null })])
  })
})

describe('addableBotProjects', () => {
  it('lists projects outside its folders, never folders opened in Orca', () => {
    const projects = [
      { id: 'a', displayName: 'kanban-app', path: '/Users/me/Projects/kanban-app' },
      { id: 'b', displayName: 'notes-site', path: '/Users/me/Projects/notes-site' },
      { id: 'c', displayName: 'Downloads', path: '/Users/me/Downloads', kind: 'folder' },
      { id: 'd', displayName: 'no-path' }
    ]
    expect(addableBotProjects(projects, FILE.folders, HOME)).toEqual([
      { id: 'b', name: 'notes-site', path: '/Users/me/Projects/notes-site' }
    ])
  })
})

describe('botProjectSessions', () => {
  it('lists sessions under its folders that it was not given', () => {
    const inFolder = session({ id: 'in' })
    const given = session({ id: 'given', sessionId: GIVEN_ID.toUpperCase() })
    const elsewhere = session({ id: 'out', cwd: '/Users/me/Projects/notes-site' })
    const noFolder = session({ id: 'none', cwd: null })
    expect(botProjectSessions([inFolder, given, elsewhere, noFolder], FILE, HOME)).toEqual([
      inFolder
    ])
  })
})

describe('botSessionDetail', () => {
  it('reads agent, folder under home and date', () => {
    expect(botSessionDetail(session({}), HOME, formatDate)).toBe(
      'Claude · ~/Projects/kanban-app · on 2026-12-15'
    )
    expect(
      botSessionDetail(
        session({ agent: 'new-agent', cwd: null, updatedAt: null }),
        HOME,
        formatDate
      )
    ).toBe('new-agent')
    expect(botSessionDetail(undefined, HOME, formatDate)).toBe('')
  })
})

describe('givenSessionRow', () => {
  it('prefers what the scan says of the session', () => {
    const scanned = botSessionsById([
      session({ sessionId: GIVEN_ID.toUpperCase(), title: 'Ship it' })
    ])
    expect(givenSessionRow(ENTRY, scanned, HOME, formatDate)).toEqual({
      title: 'Ship it',
      detail: 'Claude · ~/Projects/kanban-app · on 2026-12-15'
    })
  })

  it('falls back to sessions.md when the scan has not got it', () => {
    expect(givenSessionRow(ENTRY, new Map(), HOME, formatDate)).toEqual({
      title: 'Plan the launch',
      detail: 'claude'
    })
    expect(givenSessionRow({ ...ENTRY, title: '' }, new Map(), HOME, formatDate).title).toBe(
      GIVEN_ID
    )
  })
})
