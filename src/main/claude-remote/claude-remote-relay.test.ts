import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../network/http-client', () => ({ getMainHttpClient: vi.fn() }))

import type { ClaudeRemoteApi, ClaudeRemoteEventPage } from './claude-remote-api'
import { ClaudeRemoteApiError } from './claude-remote-api'
import { ClaudeRemoteRelay } from './claude-remote-relay'

function fakeApi(pages: ClaudeRemoteEventPage[]): ClaudeRemoteApi & { posted: unknown[] } {
  const posted: unknown[] = []
  return {
    posted,
    listSessions: vi.fn(async () => ({ sessions: [], nextCursor: null })),
    readEvents: vi.fn(async (_id: string, afterId: string | null) => {
      return pages.shift() ?? { events: [], lastId: afterId, hasMore: false }
    }),
    readNewestEvents: vi.fn(async () => ({ events: [], nextCursor: null })),
    postEvent: vi.fn(async (_id: string, payload: Record<string, unknown>) => {
      posted.push(payload)
    })
  }
}

function relayWith(
  api: ClaudeRemoteApi,
  settings: { model: string | null; effort: string | null } | null = null
) {
  const written: Record<string, unknown>[] = []
  const progress: (string | null)[] = []
  const relay = new ClaudeRemoteRelay({
    providerSessionId: 'local',
    remoteId: 'session_1',
    api,
    afterId: 'e0',
    workerSessionId: 'worker',
    write: (frame) => written.push(frame),
    readSettings: async () => settings,
    onProgress: (lastEventId) => progress.push(lastEventId)
  })
  return { relay, written, progress }
}

describe('ClaudeRemoteRelay', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('answers initialize itself and refuses what only a local Claude can do', () => {
    const { relay, written } = relayWith(fakeApi([]))
    relay.handleLine(
      JSON.stringify({
        type: 'control_request',
        request_id: 'r1',
        request: { subtype: 'initialize' }
      })
    )
    relay.handleLine(
      JSON.stringify({
        type: 'control_request',
        request_id: 'r2',
        request: { subtype: 'rewind_files' }
      })
    )
    expect(written[0]).toMatchObject({
      type: 'control_response',
      response: { subtype: 'success', request_id: 'r1' }
    })
    expect(written[0]).not.toHaveProperty('response.response.account')
    expect(written[1]).toMatchObject({ response: { subtype: 'error', request_id: 'r2' } })
    relay.stop()
  })

  it('answers a settings read with the model and effort claude.ai reports', async () => {
    const { relay, written } = relayWith(fakeApi([]), { model: 'claude-opus-5-5', effort: 'high' })
    relay.handleLine(
      JSON.stringify({
        type: 'control_request',
        request_id: 'r1',
        request: { subtype: 'get_settings' }
      })
    )
    await vi.waitFor(() => expect(written).toHaveLength(1))
    expect(written[0]).toMatchObject({
      response: {
        subtype: 'success',
        request_id: 'r1',
        response: { applied: { model: 'claude-opus-5-5', effort: 'high' } }
      }
    })
    relay.stop()
  })

  it('posts a message as the remote session and echoes it as this chat', async () => {
    const api = fakeApi([])
    const { relay, written } = relayWith(api)
    relay.handleLine(
      JSON.stringify({ type: 'user', uuid: 'u1', session_id: 'local', message: { content: 'hi' } })
    )
    await vi.runOnlyPendingTimersAsync()
    expect(api.posted[0]).toMatchObject({ type: 'user', uuid: 'u1', session_id: 'worker' })
    expect(written[0]).toMatchObject({
      type: 'user',
      uuid: 'u1',
      session_id: 'local',
      isReplay: true
    })
    relay.stop()
  })

  it('reports a failed send as an error result', async () => {
    const api = fakeApi([])
    vi.mocked(api.postEvent).mockRejectedValueOnce(new ClaudeRemoteApiError('no', 401))
    const { relay, written } = relayWith(api)
    relay.handleLine(JSON.stringify({ type: 'user', uuid: 'u1', message: { content: 'hi' } }))
    await vi.runOnlyPendingTimersAsync()
    expect(written[1]).toMatchObject({ type: 'result', is_error: true, session_id: 'local' })
    expect(String(written[1]?.result)).toMatch(/Sign in again/)
    relay.stop()
  })

  it('plays back new remote events as this chat, skipping its own echo and others’ requests', async () => {
    const api = fakeApi([
      {
        events: [
          { type: 'assistant', uuid: 'a0', session_id: 'w', historical: true },
          { type: 'user', uuid: 'mine', session_id: 'w' },
          { type: 'assistant', uuid: 'a1', session_id: 'w', created_at: 'x' },
          { type: 'control_request', request_id: 'q1', request: { subtype: 'get_workspace_diff' } },
          { type: 'control_request', request_id: 'q2', request: { subtype: 'can_use_tool' } },
          { type: 'control_cancel_request', request_id: 'q2' },
          { type: 'control_cancel_request', request_id: 'q9' },
          { type: 'result', uuid: 'r', session_id: 'w' }
        ],
        lastId: 'e8',
        hasMore: false
      }
    ])
    const { relay, written, progress } = relayWith(api)
    relay.handleLine(JSON.stringify({ type: 'user', uuid: 'mine', message: { content: 'x' } }))
    await vi.runOnlyPendingTimersAsync()
    relay.start()
    await vi.advanceTimersByTimeAsync(800)
    const played = written.slice(1)
    expect(played.map((frame) => frame.uuid ?? frame.request_id)).toEqual(['a1', 'q2', 'q2', 'r'])
    expect(played.every((frame) => !('session_id' in frame) || frame.session_id === 'local')).toBe(
      true
    )
    expect(played[0]).not.toHaveProperty('created_at')
    expect(progress).toContain('e8')
    relay.stop()
  })

  it('marks only what another person typed as their prompt', async () => {
    const user = (uuid: string, content: unknown, extra: Record<string, unknown> = {}) => ({
      type: 'user',
      uuid,
      session_id: 'cse_1',
      parent_tool_use_id: null,
      message: { role: 'user', content },
      ...extra
    })
    const api = fakeApi([
      {
        events: [
          user('mine', 'hi'),
          user('text', 'from the Claude app'),
          user('blocks', [{ type: 'text', text: 'from the web' }], { origin: { kind: 'human' } }),
          user('no-parent-field', 'from a phone', { parent_tool_use_id: undefined }),
          user('tool', [{ type: 'tool_result', tool_use_id: 't', content: 'ok' }]),
          user('subagent', 'a task', { parent_tool_use_id: 't' }),
          user('meta', 'injected', { isMeta: true }),
          user('task', 'done', { origin: { kind: 'task-notification' } })
        ],
        lastId: 'e8',
        hasMore: false
      }
    ])
    const { relay, written } = relayWith(api)
    relay.handleLine(JSON.stringify({ type: 'user', uuid: 'mine', message: { content: 'hi' } }))
    await vi.runOnlyPendingTimersAsync()
    relay.start()
    await vi.advanceTimersByTimeAsync(800)
    const played = written.slice(1)
    expect(played).toHaveLength(7)
    expect(
      played.filter((frame) => frame.orca_viewer_prompt === true).map((frame) => frame.uuid)
    ).toEqual(['text', 'blocks', 'no-parent-field'])
    relay.stop()
  })

  it('forwards a request the remote answers and passes its answer back', async () => {
    const api = fakeApi([])
    const { relay, written } = relayWith(api)
    relay.handleLine(
      JSON.stringify({
        type: 'control_request',
        request_id: 'i1',
        request: { subtype: 'interrupt' }
      })
    )
    await vi.runOnlyPendingTimersAsync()
    expect(api.posted[0]).toMatchObject({ type: 'control_request', request_id: 'i1' })
    vi.mocked(api.readEvents).mockResolvedValueOnce({
      events: [{ type: 'control_response', response: { subtype: 'success', request_id: 'i1' } }],
      lastId: 'e1',
      hasMore: false
    })
    await vi.advanceTimersByTimeAsync(800)
    expect(written).toContainEqual(
      expect.objectContaining({
        type: 'control_response',
        response: expect.objectContaining({ request_id: 'i1' })
      })
    )
    relay.stop()
  })
})
