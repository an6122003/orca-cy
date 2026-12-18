import { describe, expect, it } from 'vitest'
import type { RpcResponse } from '../transport/rpc/rpc-wire-types'
import type { MobileSessionsViewRow } from './sessions-view-operations'
import { sessionsViewRowResume } from './sessions-view-row-resume'

const ROW: MobileSessionsViewRow = {
  id: 'row-1',
  title: 'A session',
  agent: 'claude',
  appLabel: 'Claude Code',
  updatedAt: null,
  state: null,
  statusLine: null,
  nested: false,
  fork: false,
  chat: null,
  resume: null,
  prepareResume: true
}

function computer(reply: RpcResponse) {
  const sent: { method: string; params: unknown }[] = []
  return {
    sent,
    client: {
      sendRequest: async (method: string, params?: unknown): Promise<RpcResponse> => {
        sent.push({ method, params })
        return reply
      }
    }
  }
}

const opensOnComputer = () => new Error('opens on the computer')

describe('sessionsViewRowResume', () => {
  it('asks the computer to ready a row by its id alone, then resumes what it answers', async () => {
    const resume = { providerSessionId: 'sid', workspaceId: 'ws-1' }
    const pc = computer({ id: '1', ok: true, result: { kind: 'prepare-resume', resume } })
    await expect(sessionsViewRowResume(pc.client, ROW, opensOnComputer)).resolves.toEqual(resume)
    expect(pc.sent).toEqual([{ method: 'sessionsView.prepareResume', params: { rowId: 'row-1' } }])
  })

  it('uses a row’s own resume without asking', async () => {
    const resume = { providerSessionId: 'sid', workspaceId: 'ws-1' }
    const pc = computer({ id: '1', ok: true, result: null })
    await expect(
      sessionsViewRowResume(pc.client, { ...ROW, resume }, opensOnComputer)
    ).resolves.toEqual(resume)
    expect(pc.sent).toEqual([])
  })

  it('keeps today’s answer for a row or a computer that cannot ready it', async () => {
    const old = computer({
      id: '1',
      ok: false,
      error: { code: 'method_not_found', message: 'Unknown method' }
    })
    await expect(sessionsViewRowResume(old.client, ROW, opensOnComputer)).rejects.toThrow(
      'opens on the computer'
    )
    await expect(
      sessionsViewRowResume(old.client, { ...ROW, prepareResume: false }, opensOnComputer)
    ).rejects.toThrow('opens on the computer')
  })

  it('shows the computer’s own reason when it could not ready the row', async () => {
    const pc = computer({
      id: '1',
      ok: false,
      error: { code: 'runtime_error', message: 'The folder is gone.' }
    })
    await expect(sessionsViewRowResume(pc.client, ROW, opensOnComputer)).rejects.toThrow(
      'The folder is gone.'
    )
  })
})
