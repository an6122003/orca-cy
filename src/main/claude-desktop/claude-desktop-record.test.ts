import { describe, expect, it } from 'vitest'
import { claudeDesktopEntriesFromRecord } from './claude-desktop-record'

const CLI = '11111111-1111-4111-8111-111111111111'
const OLD_CLI = '22222222-2222-4222-8222-222222222222'

describe('claudeDesktopEntriesFromRecord', () => {
  it('reads a sub-session, its pull requests and Desktop status line', () => {
    const [current, previous] = claudeDesktopEntriesFromRecord(
      {
        sessionId: 'local_child',
        cliSessionId: CLI,
        previousCliSessionIds: [OLD_CLI],
        title: 'Staging DB access',
        spawnedFrom: { sessionId: 'local_parent', sideSession: true, title: 'Parent' },
        prs: [
          { prNumber: 14, state: 'MERGED', url: 'https://github.com/acme/app/pull/14' },
          { prNumber: 15, state: 'OPEN', url: 'javascript:alert(1)' },
          { prNumber: 'x', state: 'OPEN' }
        ],
        postTurnSummary: {
          status_detail: '  Gave the tester\n read access ',
          status_category: 'completed'
        },
        lastActivityAt: 2_000,
        lastFocusedAt: 1_000
      },
      'Claude-Second',
      'acct'
    )
    expect(current).toMatchObject({
      cliSessionId: CLI,
      currentCliSessionId: CLI,
      desktopId: 'local_child',
      parentDesktopId: 'local_parent',
      fork: false,
      statusLine: 'Gave the tester read access',
      pullRequests: [
        { number: 14, state: 'merged', url: 'https://github.com/acme/app/pull/14' },
        { number: 15, state: 'open', url: null }
      ]
    })
    expect(previous).toMatchObject({ cliSessionId: OLD_CLI, currentCliSessionId: CLI })
  })

  it('marks a fork and falls back to the wrap-up recap', () => {
    const [entry] = claudeDesktopEntriesFromRecord(
      {
        sessionId: 'local_fork',
        cliSessionId: CLI,
        forkedFromSessionId: 'local_parent',
        turnWrapUp: { description: 'Fixed the login link' }
      },
      'Claude',
      'acct'
    )
    expect(entry).toMatchObject({
      parentDesktopId: 'local_parent',
      fork: true,
      statusLine: 'Fixed the login link'
    })
  })
})
