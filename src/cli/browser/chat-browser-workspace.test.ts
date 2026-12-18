// A chat in ~ working in ~/project opens its browser tabs beside the chat, not in the project's
// workspace, so they show next to it on the computer and in the phone chat's browser strip.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RUNTIME_SOURCE_ID_ENV } from '../../shared/remote-runtime/host-catalog/runtime-source-env'
import { RuntimeClient } from '../runtime/client'
import { getBrowserWorktreeSelector } from '../workspace-selection/workspace-selector'
import { getBrowserTabsWorktreeSelector } from './browser-command-target'

const SESSION_ID = '3f2c9a1e-7b44-4d0a-9c1e-5a6b7c8d9e0f'
const home = mkdtempSync(join(tmpdir(), 'orca-chat-browser-'))
const project = join(home, 'project')
mkdirSync(project)
const folder = (id: string, folderPath: string) => ({
  id,
  projectGroupId: 'group',
  name: id,
  folderPath,
  executionHostId: 'local',
  linkedTask: null
})

function chatClient(): RuntimeClient {
  const client = new RuntimeClient(join(home, 'user-data'), 60_000, null, null)
  const results: Record<string, unknown> = {
    'worktree.list': { worktrees: [] },
    'folderWorkspace.list': {
      folderWorkspaces: [folder('home', home), folder('project', project)]
    },
    'projectGroup.list': { groups: [] },
    'repo.list': { repos: [] },
    'orchestration.partyLocation': {
      location: { kind: 'chat', sessionId: SESSION_ID, worktreeId: 'folder:home' }
    }
  }
  vi.spyOn(client, 'call').mockImplementation(async (method) => ({
    id: 'req',
    ok: true,
    _meta: { runtimeId: 'host' },
    result: results[method]
  }))
  return client
}

beforeEach(() => {
  vi.stubEnv(RUNTIME_SOURCE_ID_ENV, '')
  vi.stubEnv('ORCA_WORKTREE_ID', '')
  vi.stubEnv('ORCA_WORKSPACE_ID', '')
  vi.stubEnv('ORCA_AGENT_SESSION_ID', SESSION_ID)
})
afterEach(() => vi.unstubAllEnvs())
afterAll(() => rmSync(home, { recursive: true, force: true }))

describe('browser commands from a chat whose workspace encloses a deeper one', () => {
  it('use the chat’s own workspace', async () => {
    await expect(getBrowserTabsWorktreeSelector(new Map(), project, chatClient())).resolves.toBe(
      'folder:home'
    )
  })

  it('leave other commands on the workspace enclosing cwd', async () => {
    await expect(getBrowserWorktreeSelector(new Map(), project, chatClient())).resolves.toBe(
      'folder:project'
    )
  })

  it('keep an explicit --worktree', async () => {
    const flags = new Map([['worktree', 'folder:project']])
    await expect(getBrowserTabsWorktreeSelector(flags, project, chatClient())).resolves.toBe(
      'folder:project'
    )
  })

  it('leave a terminal’s caller on the workspace enclosing cwd', async () => {
    vi.stubEnv('ORCA_AGENT_SESSION_ID', '')
    await expect(getBrowserTabsWorktreeSelector(new Map(), project, chatClient())).resolves.toBe(
      'folder:project'
    )
  })
})
