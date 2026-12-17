import { describe, expect, it } from 'vitest'
import { claudeRemoteTranscriptLines, claudeRemoteTranscriptPath } from './claude-remote-transcript'

const identity = { sessionId: 'local-id', cwd: '/work/app' }

describe('claudeRemoteTranscriptLines', () => {
  it('keeps the conversation in order, chained, without transport fields', () => {
    const lines = claudeRemoteTranscriptLines(
      [
        { type: 'system', subtype: 'init', uuid: 's1', session_id: 'w' },
        {
          type: 'user',
          uuid: 'u1',
          session_id: 'w',
          parent_tool_use_id: null,
          created_at: '2026-12-01T00:00:00Z',
          historical: true,
          message: { role: 'user', content: 'hi' }
        },
        {
          type: 'assistant',
          uuid: 'a1',
          session_id: 'w',
          parent_tool_use_id: 'tool-1',
          message: { role: 'assistant', content: [] }
        },
        {
          type: 'assistant',
          uuid: 'a2',
          session_id: 'w',
          parent_tool_use_id: null,
          message: { role: 'assistant', content: [] }
        },
        { type: 'user', uuid: 'u1', message: { role: 'user', content: 'hi' } },
        {
          type: 'user',
          uuid: 'u2',
          tool_use_result: { stdout: 'ok' },
          message: { role: 'user', content: [] }
        },
        { type: 'system', subtype: 'compact_boundary', uuid: 'c1' },
        { type: 'result', uuid: 'r1' }
      ],
      identity
    ).map((line) => JSON.parse(line))
    expect(lines.map((line) => line.uuid)).toEqual(['u1', 'a1', 'a2', 'u2', 'c1'])
    expect(lines.map((line) => line.parentUuid)).toEqual([null, null, 'u1', 'a2', 'u2'])
    expect(lines[1]).toMatchObject({ isSidechain: true, parent_tool_use_id: 'tool-1' })
    expect(lines[2]).not.toHaveProperty('parent_tool_use_id')
    expect(lines[0]).toMatchObject({
      sessionId: 'local-id',
      cwd: '/work/app',
      isSidechain: false,
      timestamp: '2026-12-01T00:00:00Z'
    })
    expect(lines[0]).not.toHaveProperty('session_id')
    expect(lines[0]).not.toHaveProperty('historical')
    expect(lines[0]).not.toHaveProperty('created_at')
    expect(lines[3].toolUseResult).toEqual({ stdout: 'ok' })
    expect(lines[3]).not.toHaveProperty('tool_use_result')
  })

  it('chains each subagent beside the conversation, under the call that started it', () => {
    const lines = claudeRemoteTranscriptLines(
      [
        { type: 'user', uuid: 'u1', parent_tool_use_id: null, message: { content: 'go' } },
        { type: 'assistant', uuid: 'a1', parent_tool_use_id: null, message: { content: [] } },
        { type: 'user', uuid: 's1', parent_tool_use_id: 'agent-a', message: { content: 'task' } },
        { type: 'user', uuid: 't1', parent_tool_use_id: 'agent-b', message: { content: 'task' } },
        { type: 'assistant', uuid: 's2', parent_tool_use_id: 'agent-a', message: { content: [] } },
        { type: 'user', uuid: 'u2', parent_tool_use_id: null, message: { content: [] } }
      ],
      identity
    ).map((line) => JSON.parse(line))
    expect(lines.map((line) => [line.uuid, line.parentUuid, line.isSidechain])).toEqual([
      ['u1', null, false],
      ['a1', 'u1', false],
      ['s1', null, true],
      ['t1', null, true],
      ['s2', 's1', true],
      ['u2', 'a1', false]
    ])
  })

  it('puts the transcript in the folder Claude Code uses for the workspace', () => {
    expect(claudeRemoteTranscriptPath('/home/.claude', '/work/app', 'id')).toMatch(
      /[\\/]home[\\/]\.claude[\\/]projects[\\/]-work-app[\\/]id\.jsonl$/
    )
  })
})
