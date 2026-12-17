import { expect, it } from 'vitest'
import { readTeleportScreen, screenMessage, trustMenuMoves } from './claude-cloud-sessions-screen'

it('reads the picker rows once it shows them', () => {
  const screen = [
    '────────',
    '  Teleport',
    '       Updated  Origin          Session title',
    '  ❯ 1. 2h ago   Remote Control  Orca bot setup: per-project or per-role',
    '    2. 2d ago   Remote Control  Setup guide for Mac and Windows',
    '  ↑/↓ to navigate · enter to resume · esc to cancel'
  ]
  expect(readTeleportScreen(screen)).toEqual({
    status: 'ok',
    sessions: [
      {
        index: 1,
        updated: '2h ago',
        origin: 'Remote Control',
        title: 'Orca bot setup: per-project or per-role'
      },
      {
        index: 2,
        updated: '2d ago',
        origin: 'Remote Control',
        title: 'Setup guide for Mac and Windows'
      }
    ]
  })
})

it('waits while loading and reports the trust question', () => {
  expect(readTeleportScreen(['  Loading sessions…'])).toBe(null)
  expect(readTeleportScreen(['  ❯ No, exit', '    Yes, I trust this folder'])).toEqual({
    status: 'needs-trust'
  })
})

it('finds "Yes, I trust this folder" whichever order the answers come in', () => {
  const yesFirst = [
    'Do you trust the files in this folder?',
    ' ❯ 1. Yes, I trust this folder',
    '   2. No, exit',
    'enter to confirm · esc to cancel'
  ]
  expect(trustMenuMoves(yesFirst)).toBe(0)
  expect(trustMenuMoves(['  ❯ No, exit', '    Yes, I trust this folder'])).toBe(1)
  expect(trustMenuMoves(['    Yes, I trust this folder', '  ❯ No, exit'])).toBe(-1)
  expect(trustMenuMoves(['Loading…'])).toBe(null)
})

it('reads the list even with an answered trust question above it', () => {
  expect(
    readTeleportScreen([
      ' ❯ 1. Yes, I trust this folder',
      ' ❯ 1.  10m ago   Remote Control   Campaign Hub deployment context',
      '↑/↓ to navigate · enter to resume · esc to cancel'
    ])
  ).toEqual({
    status: 'ok',
    sessions: [
      {
        index: 1,
        updated: '10m ago',
        origin: 'Remote Control',
        title: 'Campaign Hub deployment context'
      }
    ]
  })
})

it('words an error from the last lines Claude printed', () => {
  expect(screenMessage(['────', '', 'Error: not signed in', 'Run claude auth login'])).toBe(
    'Error: not signed in Run claude auth login'
  )
})
