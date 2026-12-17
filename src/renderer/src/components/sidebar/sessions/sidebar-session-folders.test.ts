import { expect, it } from 'vitest'
import { aiVaultSessionAt } from '../../../../../shared/ai-vault/session-display/ai-vault-session-test-fixture'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { PATH_EXISTENCE_BATCH_MAX } from '../../../../../shared/file-access/path-existence-batch'
import {
  findMissingFolders,
  isBotFolder,
  isHomeFolder,
  isInMissingFolder,
  localSessionFolders
} from './sidebar-session-folders'

function at(cwd: string | null, host: AiVaultSession['executionHostId'] = 'local'): AiVaultSession {
  return { ...aiVaultSessionAt('/w/app'), cwd, executionHostId: host }
}

it('lists each local folder once and leaves remote ones out', () => {
  expect(
    localSessionFolders([at('/w/b'), at('/w/a'), at('/w/b'), at(null), at('/srv/x', 'ssh:box')])
  ).toEqual(['/w/a', '/w/b'])
})

it('hides only local sessions whose folder is known to be gone', () => {
  const missing = new Set(['/w/gone', '/srv/x'])
  expect(isInMissingFolder(at('/w/gone'), missing)).toBe(true)
  expect(isInMissingFolder(at('/w/here'), missing)).toBe(false)
  expect(isInMissingFolder(at(null), missing)).toBe(false)
  expect(isInMissingFolder(at('/srv/x', 'ssh:box'), missing)).toBe(false)
})

it('asks in batches and keeps folders the shell refused', async () => {
  const folders = Array.from({ length: PATH_EXISTENCE_BATCH_MAX + 2 }, (_, i) => `/w/${i}`)
  const batches: number[] = []
  const missing = await findMissingFolders(folders, async (paths) => {
    batches.push(paths.length)
    return paths.map((path) =>
      path === '/w/1' ? false : path === '/w/2' ? { error: 'refused' } : path !== '/w/129'
    )
  })
  expect(batches).toEqual([PATH_EXISTENCE_BATCH_MAX, 2])
  expect([...missing].sort()).toEqual(['/w/1', '/w/129'])
})

it('knows the home folder and bot folders, and nothing below or beside them', () => {
  for (const home of ['~', '/Users/me', '/Users/me/', '/home/me', '/root', 'C:\\Users\\me']) {
    expect(isHomeFolder(home)).toBe(true)
  }
  for (const other of ['/Users/me/Projects/app', '/Users', '~/code', null, '']) {
    expect(isHomeFolder(other)).toBe(false)
  }
  expect(isBotFolder('/Users/me/.orca/bots/kiosk')).toBe(true)
  expect(isBotFolder('/Users/me/.orca/bots')).toBe(true)
  expect(isBotFolder('/Users/me/.orca/workspaces/app')).toBe(false)
})
