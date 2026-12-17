import { expect, it } from 'vitest'
import {
  NEW_BOT_SESSIONS_FILE,
  homeFromBotFolder,
  inBotFolders,
  parseBotSessionsFile,
  tildePath,
  withBotFolderAdded,
  withBotFolderRemoved,
  withBotSessionRemoved
} from './bot-sessions-file'

const FILE = `# My sessions

## My folders
A session whose folder is inside one of these is mine automatically.
- folder: \`~/Projects/kiosk*\`
- folder: \`~/Bots/kiosk\`

## Attached
- session: claude 0b6f2c1e-1111-4222-8333-944455556666 — Fix login — for the launch (added 2026-12-15)
`

it('reads folders and attached sessions', () => {
  expect(parseBotSessionsFile(FILE)).toEqual({
    folders: ['~/Projects/kiosk*', '~/Bots/kiosk'],
    attached: [{ agent: 'claude', id: '0b6f2c1e-1111-4222-8333-944455556666', title: 'Fix login' }]
  })
})

it('adds a folder at the end of My folders, once, and removes it', () => {
  const added = withBotFolderAdded(FILE, '~/Projects/new')
  expect(added).toContain('- folder: `~/Bots/kiosk`\n- folder: `~/Projects/new`\n\n## Attached')
  expect(withBotFolderAdded(added, '~/Projects/new')).toBe(added)
  expect(withBotFolderRemoved(added, '~/Projects/new')).not.toContain('~/Projects/new')
  expect(parseBotSessionsFile(withBotFolderAdded(NEW_BOT_SESSIONS_FILE, '/x')).folders).toEqual([
    '/x'
  ])
})

it('removes an attached session', () => {
  expect(
    parseBotSessionsFile(withBotSessionRemoved(FILE, '0B6F2C1E-1111-4222-8333-944455556666'))
      .attached
  ).toEqual([])
})

it('matches a session folder or a folder above it, like fnmatch', () => {
  const home = '/Users/me'
  expect(inBotFolders('/Users/me/Projects/kiosk-web/src', ['~/Projects/kiosk*'], home)).toBe(true)
  expect(inBotFolders('/Users/me/Projects/other', ['~/Projects/kiosk*'], home)).toBe(false)
  expect(inBotFolders('/Users/me/Bots/kiosk', ['~/Bots/kiosk/'], home)).toBe(true)
  expect(inBotFolders(null, ['~/Bots/kiosk'], home)).toBe(false)
})

it('writes paths under home with a tilde and finds home from a bot folder', () => {
  expect(tildePath('/Users/me/Projects/a', '/Users/me')).toBe('~/Projects/a')
  expect(tildePath('/opt/a', '/Users/me')).toBe('/opt/a')
  expect(homeFromBotFolder('/Users/me/.orca/bots/kiosk')).toBe('/Users/me')
})
