import { expect, it } from 'vitest'
import { aiVaultSessionAt } from '../../../../../shared/ai-vault/session-display/ai-vault-session-test-fixture'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { SidebarSessionsGroup } from './sidebar-sessions-groups'
import { mergeProjectSessionGroups } from './sidebar-project-sessions'

function session(id: string, updatedAt: string): AiVaultSession {
  return { ...aiVaultSessionAt('/w/app'), id, sessionId: id, updatedAt }
}

function folderGroup(folder: string | null, sessions: AiVaultSession[]): SidebarSessionsGroup {
  return {
    key: `sessions:folder:${folder ?? ''}`,
    label: folder ?? 'No folder',
    folder,
    sessions,
    children: new Map(),
    count: sessions.length
  }
}

const PROJECTS = [
  {
    repoId: 'orca',
    label: 'Orca',
    paths: ['/code/orca', '/code/worktrees/orca-fix'],
    nested: true
  },
  { repoId: 'vendored', label: 'Vendored lib', paths: ['/code/orca/vendor/lib'], nested: true }
]

it("folds a project's folders and workspaces into one group named for it", () => {
  const merged = mergeProjectSessionGroups(
    [
      folderGroup('/code/orca', [session('a', '2026-12-01T00:00:00Z')]),
      folderGroup('/code/worktrees/orca-fix/', [session('b', '2026-12-03T00:00:00Z')]),
      folderGroup('/code/orca/.claude/worktrees/x', [session('c', '2026-12-02T00:00:00Z')]),
      folderGroup('/code/orca/vendor/lib/src', [session('d', '2026-12-04T00:00:00Z')]),
      folderGroup('/code/orca-other', [session('e', '2026-12-05T00:00:00Z')]),
      folderGroup(null, [session('f', '2026-11-01T00:00:00Z')])
    ],
    PROJECTS
  )
  expect(merged.map((group) => group.label)).toEqual([
    '/code/orca-other',
    'Vendored lib',
    'Orca',
    'No folder'
  ])
  const orca = merged.find((group) => group.repoId === 'orca')
  expect(orca?.sessions.map((row) => row.id)).toEqual(['b', 'c', 'a'])
  expect(orca?.count).toBe(3)
  expect(orca?.key).toBe('sessions:project:orca')
})

it('keeps Pinned first, whatever is newer', () => {
  const pinned: SidebarSessionsGroup = {
    key: 'sessions:pinned',
    label: 'Pinned',
    sessions: [session('p', '2026-01-01T00:00:00Z')],
    children: new Map(),
    count: 1
  }
  const merged = mergeProjectSessionGroups(
    [pinned, folderGroup('/code/orca', [session('a', '2026-12-01T00:00:00Z')])],
    PROJECTS
  )
  expect(merged.map((group) => group.key)).toEqual(['sessions:pinned', 'sessions:project:orca'])
})

it('lets a home or plain-folder project claim only its own folder', () => {
  const merged = mergeProjectSessionGroups(
    [
      folderGroup('/Users/me/Projects/app', [session('a', '2026-12-02T00:00:00Z')]),
      folderGroup('/Users/me', [session('h', '2026-12-01T00:00:00Z')])
    ],
    [{ repoId: 'home', label: '~', paths: ['/Users/me'], nested: false }]
  )
  expect(merged.map((group) => group.label)).toEqual(['/Users/me/Projects/app', '~'])
})
