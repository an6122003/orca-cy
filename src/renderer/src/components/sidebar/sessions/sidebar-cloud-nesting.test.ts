import { describe, expect, it } from 'vitest'
import { nestCloudSessions } from './sidebar-cloud-nesting'

type Row = { title: string; id: string | null; parentId: string | null }

const rows: Row[] = [
  { title: 'fork Atlas', id: 'cse_02', parentId: 'session_01' },
  { title: 'Toolkit', id: 'cse_03', parentId: null },
  { title: 'Atlas', id: 'cse_01', parentId: null },
  { title: 'Atlas sub', id: 'cse_04', parentId: 'session_02' },
  { title: 'Orphan', id: 'cse_05', parentId: 'session_99' }
]

function shape(list: ReturnType<typeof nestCloudSessions<Row>>): string[] {
  return list.map((row) => `${'  '.repeat(row.depth)}${row.session.title}(${row.children})`)
}

describe('nestCloudSessions', () => {
  it('puts forks and started sessions under their parent, matching ids across spellings', () => {
    expect(shape(nestCloudSessions(rows, (row) => row))).toEqual([
      'Toolkit(0)',
      'Atlas(1)',
      '  fork Atlas(1)',
      '    Atlas sub(0)',
      'Orphan(0)'
    ])
  })

  it('leaves out what sits under a folded session', () => {
    expect(shape(nestCloudSessions(rows, (row) => row, new Set(['cse_01'])))).toEqual([
      'Toolkit(0)',
      'Atlas(1)',
      'Orphan(0)'
    ])
  })

  it('keeps sessions without details, and a loop of parents, at the top', () => {
    const loop: Row[] = [
      { title: 'A', id: 'cse_a', parentId: 'session_b' },
      { title: 'B', id: 'cse_b', parentId: 'session_a' },
      { title: 'C', id: null, parentId: null }
    ]
    expect(shape(nestCloudSessions(loop, (row) => (row.id ? row : null)))).toEqual([
      'A(0)',
      'B(0)',
      'C(0)'
    ])
  })
})
