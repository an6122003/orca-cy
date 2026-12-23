import { describe, expect, it } from 'vitest'
import { groupCloudRowsByProject } from './cloud-project-groups'

type Row = { title: string; depth: number; repository: string | null }

const row = (title: string, repository: string | null, depth = 0): Row => ({
  title,
  depth,
  repository
})

function shape(rows: Row[]): [string | null, string[]][] {
  return groupCloudRowsByProject(rows, {
    depth: (one) => one.depth,
    repository: (one) => one.repository
  }).map((group) => [group.label, group.rows.map((one) => one.title)])
}

describe('groupCloudRowsByProject', () => {
  it('gathers each project’s sessions in list order, with those without one last', () => {
    expect(
      shape([
        row('No repo', null),
        row('App 1', 'acme/app'),
        row('Site', 'acme/site'),
        row('App 2', 'acme/app')
      ])
    ).toEqual([
      ['app', ['App 1', 'App 2']],
      ['site', ['Site']],
      [null, ['No repo']]
    ])
  })

  it('keeps sub-sessions under their parent, whatever project they name', () => {
    expect(
      shape([
        row('App', 'acme/app'),
        row('Sub', null, 1),
        row('Sub of sub', 'acme/site', 2),
        row('Site', 'acme/site')
      ])
    ).toEqual([
      ['app', ['App', 'Sub', 'Sub of sub']],
      ['site', ['Site']]
    ])
  })

  it('names the owner only when two projects share a name', () => {
    expect(
      shape([row('A', 'acme/app'), row('B', 'other/app'), row('C', 'acme/site')]).map(
        ([label]) => label
      )
    ).toEqual(['acme/app', 'other/app', 'site'])
  })
})
