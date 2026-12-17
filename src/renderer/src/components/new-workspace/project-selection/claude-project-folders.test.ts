import { expect, it } from 'vitest'
import type { ClaudeDesktopSessionEntry } from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import {
  claudeFolderFromOptionId,
  claudeFolderOption,
  claudeProjectFolders
} from './claude-project-folders'

function entry(
  folder: string,
  lastActivityAt: number,
  extra: Partial<ClaudeDesktopSessionEntry> = {}
): ClaudeDesktopSessionEntry {
  return {
    cliSessionId: 'id',
    currentCliSessionId: 'id',
    desktopId: null,
    parentDesktopId: null,
    fork: false,
    pullRequests: [],
    statusLine: null,
    profileId: 'Claude',
    accountId: 'acct',
    title: null,
    folder,
    cwd: folder,
    sshHost: null,
    pinned: false,
    sideChat: false,
    createdAt: null,
    archived: false,
    needsYou: false,
    unseenReply: false,
    lastActivityAt,
    lastFocusedAt: null,
    ...extra
  }
}

it('lists Claude folders newest first, minus home, bots, archived, SSH and Orca projects', () => {
  const home = '/Users/me'
  const folders = claudeProjectFolders(
    [
      entry('/Users/me/Projects/a', 1),
      entry('/Users/me/Projects/b', 5),
      entry('/Users/me/Projects/a', 9),
      entry('/Users/me', 10),
      entry('/Users/me/.orca/bots/kiosk', 10),
      entry('/Users/me/Projects/old', 10, { archived: true }),
      entry('/srv/remote', 10, { sshHost: 'box' }),
      entry('/Users/me/Projects/orca/src', 10)
    ],
    ['/Users/me/Projects/orca'],
    home
  )
  expect(folders).toEqual(['/Users/me/Projects/a', '/Users/me/Projects/b'])
})

it('round-trips a folder through its option id', () => {
  const option = claudeFolderOption('/Users/me/Projects/a', '/Users/me', 'Claude')
  expect(option.displayName).toBe('a')
  expect(option.detail).toBe('Claude · ~/Projects/a')
  expect(claudeFolderFromOptionId(option.id)).toBe('/Users/me/Projects/a')
})
