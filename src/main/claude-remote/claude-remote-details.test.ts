import { describe, expect, it } from 'vitest'
import type { ClaudeRemoteApi } from './claude-remote-api'
import {
  claudeRemoteSessionDetails,
  readClaudeRemoteSessionSettings
} from './claude-remote-details'
import { claudeRemoteProviderSessionId } from './claude-remote-registry'

describe('claudeRemoteSessionDetails', () => {
  it('reads the model, effort, context, repository and branch claude.ai reports', () => {
    expect(
      claudeRemoteSessionDetails({
        id: 'cse_1',
        title: 'Campaign Hub deployment',
        connection_status: 'connected',
        status_bucket: 'blocked',
        worker_status: 'idle',
        unread: true,
        client_metadata: { displayParentSessionId: 'session_0' },
        config: {
          model: 'claude-sonnet-5-5',
          effort_level: 'medium',
          sources: [{ type: 'git_repository', url: 'https://github.com/acme/hub.git' }]
        },
        external_metadata: {
          model: 'claude-opus-5-5',
          effort_level: 'high',
          context_usage: { used_tokens: 193829, max_tokens: 400000 },
          current_branches: { 'acme/hub': 'deploy-fix' },
          container_cc_version: '2.1.347'
        }
      })
    ).toEqual({
      title: 'Campaign Hub deployment',
      id: 'cse_1',
      parentId: 'session_0',
      orcaId: claudeRemoteProviderSessionId('cse_1'),
      working: false,
      needsYou: true,
      unread: true,
      fork: false,
      model: 'claude-opus-5-5',
      effort: 'high',
      context: { used: 193829, max: 400000 },
      repository: 'acme/hub',
      branch: 'deploy-fix',
      connected: true,
      claudeCodeVersion: '2.1.347'
    })
  })

  it('falls back to the session config and leaves out what is not reported', () => {
    expect(
      claudeRemoteSessionDetails({
        title: 'Plain',
        connection_status: 'disconnected',
        config: { model: 'claude-haiku-5-5' },
        external_metadata: { context_usage: { used_tokens: 10 } }
      })
    ).toEqual({
      title: 'Plain',
      id: null,
      parentId: null,
      orcaId: null,
      working: false,
      needsYou: false,
      unread: false,
      fork: false,
      model: 'claude-haiku-5-5',
      effort: null,
      context: null,
      repository: null,
      branch: null,
      connected: false,
      claudeCodeVersion: null
    })
    expect(claudeRemoteSessionDetails({ id: 'no-title' })).toBeNull()
  })

  it('reads a running turn and marks forks by their title', () => {
    const running = claudeRemoteSessionDetails({
      title: 'fork Atlas - Campaign Hub',
      worker_status: 'running',
      status_bucket: 'completed'
    })
    expect(running).toMatchObject({ working: true, needsYou: false, fork: true })
  })
})

describe('readClaudeRemoteSessionSettings', () => {
  it('finds the session on a later page and reads its model and effort', async () => {
    const pages = [
      { sessions: [{ id: 'session_a', title: 'A', details: null }], nextCursor: 'c1' },
      {
        sessions: [
          {
            id: 'session_b',
            title: 'B',
            details: claudeRemoteSessionDetails({
              title: 'B',
              external_metadata: { model: 'claude-opus-5-5', effort_level: 'xhigh' }
            })
          }
        ],
        nextCursor: null
      }
    ]
    const api: ClaudeRemoteApi = {
      listSessions: async () => pages.shift() ?? { sessions: [], nextCursor: null },
      readEvents: async () => ({ events: [], lastId: null, hasMore: false }),
      readNewestEvents: async () => ({ events: [], nextCursor: null }),
      postEvent: async () => {}
    }
    expect(await readClaudeRemoteSessionSettings(api, 'session_b')).toEqual({
      model: 'claude-opus-5-5',
      effort: 'xhigh'
    })
  })
})
