import { describe, expect, it } from 'vitest'
import {
  mainCheckoutForRecord,
  mainCheckoutFromGitFile,
  recordFiledUnder
} from './claude-desktop-project-folder'

const imported = {
  cliSessionId: 'd450',
  cwd: '/Users/me/orca/workspaces/news-web/snakehead',
  originCwd: '/Users/me/orca/workspaces/news-web/snakehead',
  folderPlace: {
    cwd: '/Users/me/orca/workspaces/news-web/snakehead',
    realPath: '/Users/me/orca/workspaces/news-web/snakehead'
  },
  gitAnchors: [
    {
      gitRoot: '/Users/me/orca/workspaces/news-web/snakehead',
      commonDir: '/Users/me/Projects/news-web/.git'
    },
    { gitRoot: '/Users/me/Projects/news-web', commonDir: '/Users/me/Projects/news-web/.git' }
  ],
  title: 'News landing page'
}

describe('mainCheckoutForRecord', () => {
  it('finds the project an Orca workspace session belongs under', () => {
    expect(mainCheckoutForRecord(imported)).toBe('/Users/me/Projects/news-web')
  })

  it('leaves records filed already, and folders that are no Orca workspace', () => {
    expect(mainCheckoutForRecord({ ...imported, originCwd: '/Users/me/Projects/news-web' })).toBe(
      null
    )
    expect(
      mainCheckoutForRecord({
        ...imported,
        cwd: '/Users/me/Projects/news-web/.claude/worktrees/x',
        originCwd: '/Users/me/Projects/news-web/.claude/worktrees/x'
      })
    ).toBe(null)
    expect(mainCheckoutForRecord({ ...imported, gitAnchors: [] })).toBe(null)
  })
})

describe('mainCheckoutFromGitFile', () => {
  it("reads the main checkout from a worktree's .git file", () => {
    expect(
      mainCheckoutFromGitFile('gitdir: /Users/me/Projects/kiosk/.git/worktrees/kiosk-xmas\n')
    ).toBe('/Users/me/Projects/kiosk')
    expect(mainCheckoutFromGitFile('gitdir: /Users/me/Projects/kiosk/.git\n')).toBe(null)
  })
})

describe('recordFiledUnder', () => {
  it('files it as Desktop files its own worktree sessions and keeps the rest', () => {
    expect(recordFiledUnder(imported, '/Users/me/Projects/news-web', '/real/news-web')).toEqual({
      ...imported,
      originCwd: '/Users/me/Projects/news-web',
      folderPlace: {
        ...imported.folderPlace,
        origin: { cwd: '/Users/me/Projects/news-web', realPath: '/real/news-web' }
      }
    })
  })
})

describe('fileRecordUnderProject', () => {
  it('files a record on disk, but never over a newer write by Desktop', async () => {
    const { mkdtemp, readFile, stat, utimes, writeFile } = await import('node:fs/promises')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const { fileRecordUnderProject } = await import('./claude-desktop-project-folder')
    const folder = await mkdtemp(join(tmpdir(), 'orca-desktop-record-'))
    const path = join(folder, 'local_d450.json')
    await writeFile(path, JSON.stringify(imported))
    const readAt = new Date(1_800_000_000_000)
    const desktopWroteAt = new Date(1_800_000_005_000)
    await utimes(path, readAt, readAt)
    const read = (await stat(path)).mtimeMs

    await utimes(path, desktopWroteAt, desktopWroteAt)
    expect(await fileRecordUnderProject(path, imported, read)).toBe(false)

    const latest = (await stat(path)).mtimeMs
    expect(await fileRecordUnderProject(path, imported, latest)).toBe(true)
    const filed: unknown = JSON.parse(await readFile(path, 'utf8'))
    expect(filed).toMatchObject({
      originCwd: '/Users/me/Projects/news-web',
      title: 'News landing page'
    })
  })
})
