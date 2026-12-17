import { expect, it } from 'vitest'
import { withSessionAttached, withSessionDetached } from './bot-session-links'

const ID = '90ac2ac5-0060-4df5-87d3-fc8ed63ec26e'
const FILE = [
  '# My sessions',
  '',
  '## Attached',
  'Other sessions the owner gave me, one line each.',
  '(none yet)',
  '',
  '## Notes',
  'kept'
]

it('writes the line the bots session skill reads, under Attached, once', () => {
  const once = withSessionAttached(FILE, {
    agent: 'claude',
    sessionId: ID.toUpperCase(),
    title: 'Fix   sign-in — retry',
    addedOn: '2026-12-15'
  })
  const twice = withSessionAttached(once, {
    agent: 'claude',
    sessionId: ID,
    title: 'again',
    addedOn: '2026-12-16'
  })
  expect(twice).toEqual([
    '# My sessions',
    '',
    '## Attached',
    'Other sessions the owner gave me, one line each.',
    `- session: claude ${ID} — Fix sign-in - retry (added 2026-12-15)`,
    '',
    '## Notes',
    'kept'
  ])
  expect(withSessionDetached(twice, ID)).not.toContain(twice[4])
})
