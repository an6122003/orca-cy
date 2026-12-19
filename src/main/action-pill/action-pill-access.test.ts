import { describe, expect, it, vi } from 'vitest'
import type { ConnectorAccessRequest } from '../../shared/connector-bot-access-contract'
import type { ActionPillAnswer } from '../../shared/action-pill/action-pill-types'
import {
  accessDecision,
  accessPrompt,
  answerAccessRequest,
  declineAccessRequest
} from './action-pill-access'
import type { ActionPillRpc } from './action-pill-rpc'

const request: ConnectorAccessRequest = {
  requestId: 'req-1',
  botId: 'bot-1',
  source: 'slack',
  workspaceId: 'T1',
  workspaceName: 'Acme',
  requester: { id: 'U1', name: 'Sam', handle: 'sam', detail: 'Sam Lee' },
  createdAt: 1,
  expiresAt: 2
}

function choice(choiceId: string, key = 'req-1'): ActionPillAnswer {
  return { id: 'access:req-1', key, kind: 'choice', choiceId }
}

const grant = choice('granted')
const decline = choice('declined')

describe('access requests in the pill', () => {
  it('names the person, what vouches for them and where they asked', () => {
    expect(accessPrompt('Ops Helper', request, 'add')).toEqual({
      kind: 'access',
      key: 'req-1',
      person: 'Sam',
      identity: '@sam · Sam Lee',
      botName: 'Ops Helper',
      place: 'Slack (Acme)',
      full: false
    })
    expect(accessPrompt('Ops Helper', request, 'full')).toMatchObject({ full: true })
  })

  it('grants or declines the request shown, and never grants past a full list', () => {
    expect(accessDecision(request, 'add', grant)).toBe('granted')
    expect(accessDecision(request, 'add', decline)).toBe('declined')
    expect(accessDecision(request, 'full', grant)).toBeNull()
    expect(accessDecision(request, 'full', decline)).toBe('declined')
    expect(accessDecision(request, 'add', choice('granted', 'req-2'))).toBeNull()
    expect(accessDecision(request, 'add', choice('maybe'))).toBeNull()
  })

  it('closes it through bots.access.decide, counting an expired request as closed', async () => {
    const rpc = vi.fn<ActionPillRpc>(async () => ({
      ok: true,
      result: { ok: false, error: 'expired' }
    }))
    expect(await answerAccessRequest(rpc, request, 'add', grant)).toEqual({ ok: true, gone: true })
    expect(rpc).toHaveBeenCalledWith('bots.access.decide', {
      requestId: 'req-1',
      decision: 'granted'
    })
    rpc.mockResolvedValueOnce({ ok: true, result: { ok: false, error: 'unreachable' } })
    expect(await answerAccessRequest(rpc, request, 'add', decline)).toEqual({ ok: false })
    rpc.mockResolvedValueOnce({ ok: true, result: { ok: true } })
    expect(await answerAccessRequest(rpc, request, 'add', grant)).toEqual({ ok: true })
  })

  it("declines from the list as the prompt's Decline does", async () => {
    const rpc = vi.fn<ActionPillRpc>(async () => ({ ok: true, result: { ok: true } }))
    expect(await declineAccessRequest(rpc, request)).toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('bots.access.decide', {
      requestId: 'req-1',
      decision: 'declined'
    })
    rpc.mockResolvedValueOnce({ ok: false, code: 'unavailable' })
    expect(await declineAccessRequest(rpc, request)).toEqual({ ok: false })
  })
})
