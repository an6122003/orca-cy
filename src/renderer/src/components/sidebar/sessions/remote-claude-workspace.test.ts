import { beforeEach, describe, expect, it, vi } from 'vitest'

type FakeState = {
  worktreesByRepo: Record<string, unknown[]>
  folderWorkspaces: unknown[]
  remote: Set<string>
}

const state = vi.hoisted((): FakeState => ({
  worktreesByRepo: {},
  folderWorkspaces: [],
  remote: new Set()
}))

vi.mock('@/store/index', () => ({
  useAppStore: { getState: () => state }
}))
vi.mock('@/lib/agent-session/structured-agent-session-provisional-tab', () => ({
  structuredLaunchOwner: (_plan: unknown, worktreeId: string) => ({
    executionHostId: state.remote.has(worktreeId) ? 'ssh:box' : 'local'
  })
}))

import { localChatWorkspace } from './remote-claude-workspace'

function worktree(id: string, lastActivityAt: number, extra: object = {}): object {
  return { id, path: `/p/${id}`, lastActivityAt, isArchived: false, ...extra }
}

describe('localChatWorkspace', () => {
  beforeEach(() => {
    state.worktreesByRepo = {}
    state.folderWorkspaces = []
    state.remote = new Set()
  })

  it('uses the workspace on screen when it is on this computer', () => {
    state.worktreesByRepo = { r: [worktree('a', 1), worktree('b', 9)] }
    expect(localChatWorkspace('a')).toEqual({ worktreeId: 'a', path: '/p/a' })
  })

  it('falls back to the local workspace used last when the one on screen is remote', () => {
    state.worktreesByRepo = { r: [worktree('a', 5), worktree('remote', 99), worktree('b', 9)] }
    state.remote = new Set(['remote'])
    expect(localChatWorkspace('remote')).toEqual({ worktreeId: 'b', path: '/p/b' })
  })

  it('skips archived and removed workspaces and counts folder workspaces', () => {
    state.worktreesByRepo = {
      r: [
        worktree('old', 50, { isArchived: true }),
        worktree('gone', 60, { removing: true, removalRecorded: true })
      ]
    }
    state.folderWorkspaces = [
      { id: 'f1', folderPath: '/home/me', lastActivityAt: 3, isArchived: false }
    ]
    expect(localChatWorkspace(null)?.path).toBe('/home/me')
  })

  it('is null when nothing is on this computer', () => {
    state.worktreesByRepo = { r: [worktree('remote', 1)] }
    state.remote = new Set(['remote'])
    expect(localChatWorkspace(null)).toBeNull()
  })
})
