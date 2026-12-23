import { describe, expect, it } from 'vitest'
import type { ClaudeRemoteNewestEvents } from './claude-remote-api'
import { newestCloudSessionMessages } from './claude-remote-session-access'

const prompt = (uuid: string, content: unknown) => ({
  type: 'user',
  uuid,
  parent_tool_use_id: null,
  message: { role: 'user', content }
})
const reply = (uuid: string, text: string, parent: string | null = null) => ({
  type: 'assistant',
  uuid,
  parent_tool_use_id: parent,
  message: { role: 'assistant', content: [{ type: 'text', text }] }
})

function pages(...all: Record<string, unknown>[][]) {
  const cursors: (string | null)[] = []
  return {
    cursors,
    readNewestEvents: async (
      _id: string,
      cursor: string | null
    ): Promise<ClaudeRemoteNewestEvents> => {
      cursors.push(cursor)
      const page = Number(cursor ?? 0)
      return {
        events: (all[page] ?? []).map((event) => ({ event, at: null })),
        nextCursor: page + 1 < all.length ? String(page + 1) : null
      }
    }
  }
}

describe('newestCloudSessionMessages', () => {
  it('gives what people and Claude said, oldest first, without tool output, subagents or repeats', async () => {
    const api = pages(
      [
        reply('r2', 'Done'),
        reply('sub', 'From a subagent', 'toolu_1'),
        prompt('t1', [{ type: 'tool_result', tool_use_id: 'toolu_1', content: 'output' }]),
        prompt('p1', 'Run the tests')
      ],
      [prompt('p1', 'Run the tests'), { type: 'system', uuid: 's1' }, reply('r1', 'Hello')]
    )
    const said = await newestCloudSessionMessages(api, 'cse_1', 10)
    expect(said.map(({ role, text }) => [role, text])).toEqual([
      ['assistant', 'Hello'],
      ['user', 'Run the tests'],
      ['assistant', 'Done']
    ])
  })

  it('stops reading back once it has enough', async () => {
    const api = pages([reply('r3', 'c'), reply('r2', 'b')], [reply('r1', 'a')])
    const said = await newestCloudSessionMessages(api, 'cse_1', 1)
    expect(said.map(({ text }) => text)).toEqual(['c'])
    expect(api.cursors).toEqual([null])
  })
})
