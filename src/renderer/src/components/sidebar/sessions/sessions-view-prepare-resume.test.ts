import { describe, expect, it } from 'vitest'
import { aiVaultSessionAt } from '../../../../../shared/ai-vault/session-display/ai-vault-session-test-fixture'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { isPathInsideOrEqual } from '../../../../../shared/file-access/cross-platform-path'
import type { ClaudeTranscriptLookup } from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import type { SidebarSessionInfo } from './sidebar-session-info'
import { prepareSessionResume, type PrepareResumeDeps } from './sessions-view-prepare-resume'

type FakeRepo = { id: string; path: string; connectionId: null; executionHostId: null }

/** A computer with these projects, folders and transcripts; a project's workspace shows in the
 *  list once its workspaces load, and the list republishes then. */
function computer(input: {
  sessions: AiVaultSession[]
  repos?: FakeRepo[]
  loaded?: string[]
  existing?: string[]
  transcripts?: Record<string, ClaudeTranscriptLookup>
}) {
  const repos = [...(input.repos ?? [])]
  const loaded = new Set(input.loaded ?? [])
  const existing = new Set(input.existing ?? [])
  const added: [string, string][] = []
  const asked: AiVaultSession[] = []
  let pending = 0
  let clock = 0
  const deps: PrepareResumeDeps = {
    list: () => ({
      groups: [{ key: 'g', label: 'g', sessions: input.sessions, children: new Map(), count: 1 }],
      sources: {
        describe: (): SidebarSessionInfo => {
          throw new Error('not read')
        },
        resumeInChat: (session) => {
          asked.push(session)
          const repo = repos.find(
            (entry) => loaded.has(entry.id) && isPathInsideOrEqual(entry.path, session.cwd ?? '')
          )
          return repo
            ? { available: true, workspaceId: `ws-${repo.id}` }
            : { available: false, reason: 'workspace' }
        },
        untitled: 'Untitled',
        noFolder: 'No folder'
      }
    }),
    nextPublish: async (ms) => {
      if (pending > 0) {
        pending -= 1
        return true
      }
      clock += ms
      return false
    },
    now: () => clock,
    pathsExist: async (paths) => paths.map((path) => existing.has(path)),
    findClaudeTranscript: async (sessionId) => input.transcripts?.[sessionId] ?? null,
    repos: () => repos,
    addProject: async (folder, kind) => {
      added.push([folder, kind])
      const repo: FakeRepo = {
        id: `r${repos.length}`,
        path: folder,
        connectionId: null,
        executionHostId: null
      }
      repos.push(repo)
      return repo
    },
    loadWorkspaces: async (repoId) => {
      loaded.add(repoId)
      pending += 1
    }
  }
  return { deps, added, asked }
}

function session(cwd: string | null, extra: Partial<AiVaultSession> = {}): AiVaultSession {
  return { ...aiVaultSessionAt(cwd ?? '/w/none'), id: 'row', sessionId: 'sid', cwd, ...extra }
}

describe('prepareSessionResume', () => {
  it('adds a plain folder as a folder project, then resumes in its workspace', async () => {
    const pc = computer({ sessions: [session('/w/app')], existing: ['/w/app'] })
    await expect(prepareSessionResume('row', pc.deps)).resolves.toEqual({
      kind: 'prepare-resume',
      resume: { providerSessionId: 'sid', workspaceId: 'ws-r0' }
    })
    expect(pc.added).toEqual([['/w/app', 'folder']])
  })

  it('adds a folder inside a Git checkout as a Git project', async () => {
    const pc = computer({
      sessions: [session('/w/app/src')],
      existing: ['/w/app/src', '/w/app/.git']
    })
    await prepareSessionResume('row', pc.deps)
    expect(pc.added).toEqual([['/w/app/src', 'git']])
  })

  it('reuses the project that already holds the folder', async () => {
    const repo: FakeRepo = { id: 'kept', path: '/w/app', connectionId: null, executionHostId: null }
    const pc = computer({ sessions: [session('/w/app')], repos: [repo], existing: ['/w/app'] })
    await expect(prepareSessionResume('row', pc.deps)).resolves.toMatchObject({
      resume: { workspaceId: 'ws-kept' }
    })
    expect(pc.added).toEqual([])
  })

  it('says so when the folder is gone, adding nothing', async () => {
    const pc = computer({ sessions: [session('/w/gone')] })
    const reply = await prepareSessionResume('row', pc.deps)
    expect(reply.kind === 'error' && reply.message).toContain('/w/gone')
    expect(pc.added).toEqual([])
  })

  it('gives up when the session still cannot resume once the list settles', async () => {
    const pc = computer({ sessions: [session('/w/app')], existing: ['/w/app'] })
    pc.deps.loadWorkspaces = async () => undefined
    const reply = await prepareSessionResume('row', pc.deps)
    expect(reply.kind).toBe('error')
  })

  it('refuses a row a project cannot help', async () => {
    const pc = computer({ sessions: [session('/w/app', { executionHostId: 'ssh:box' })] })
    await expect(prepareSessionResume('row', pc.deps)).resolves.toMatchObject({ kind: 'error' })
    await expect(prepareSessionResume('other', pc.deps)).resolves.toMatchObject({ kind: 'error' })
  })

  it('opens a Claude Desktop row from its transcript, in the folder the transcript recorded', async () => {
    const row = session('/w/desktop-record', { id: 'claude-desktop-only:sid', filePath: '' })
    const pc = computer({
      sessions: [row],
      existing: ['/w/scratch'],
      transcripts: { sid: { path: '/claude/projects/-w-scratch/sid.jsonl', cwd: '/w/scratch' } }
    })
    await expect(prepareSessionResume('claude-desktop-only:sid', pc.deps)).resolves.toEqual({
      kind: 'prepare-resume',
      resume: { providerSessionId: 'sid', workspaceId: 'ws-r0' }
    })
    expect(pc.added).toEqual([['/w/scratch', 'folder']])
    expect(pc.asked.at(-1)).toMatchObject({
      cwd: '/w/scratch',
      filePath: '/claude/projects/-w-scratch/sid.jsonl'
    })
  })

  it('says a Claude Desktop row whose transcript Claude Code deleted cannot open', async () => {
    const row = session('/w/app', { id: 'claude-desktop-only:sid' })
    const pc = computer({ sessions: [row], existing: ['/w/app'] })
    const reply = await prepareSessionResume('claude-desktop-only:sid', pc.deps)
    expect(reply.kind === 'error' && reply.message).toContain('deleted')
    expect(pc.added).toEqual([])
  })
})
