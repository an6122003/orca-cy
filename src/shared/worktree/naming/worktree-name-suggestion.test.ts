import { describe, expect, it } from 'vitest'
import { selectProjectWorkspaceName, suggestProjectNameForPaths } from './worktree-name-suggestion'

describe('project workspace names', () => {
  it('names a blank workspace after its project folder', () => {
    expect(suggestProjectNameForPaths('/Users/me/Projects/work/news-web', [])).toBe(
      'news-web'
    )
  })

  it("gives a project's first workspace its plain name beside the project's own checkout", () => {
    expect(
      suggestProjectNameForPaths('/Users/me/Projects/kanban-app/', [
        '/Users/me/Projects/kanban-app'
      ])
    ).toBe('kanban-app')
  })

  it('counts up past names in use or retired', () => {
    const live = ['/Users/me/orca/workspaces/news-web/news-web']
    expect(
      suggestProjectNameForPaths('/p/news-web', live, {
        exhaustedTiers: 0,
        names: ['news-web-2']
      })
    ).toBe('news-web-3')
  })

  it('cleans the folder name into a usable one', () => {
    expect(selectProjectWorkspaceName('C:\\Work\\My App (v2)\\', new Set())).toBe('my-app-v2')
  })

  it('falls back to a creature name when the folder gives none', () => {
    const name = suggestProjectNameForPaths('/', [], undefined, () => 0)
    expect(name).toMatch(/^[a-z][a-z-]*$/)
  })
})
