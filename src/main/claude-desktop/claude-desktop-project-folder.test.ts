import { describe, expect, it } from 'vitest'
import { mainCheckoutForRecord, recordFiledUnder } from './claude-desktop-project-folder'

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
