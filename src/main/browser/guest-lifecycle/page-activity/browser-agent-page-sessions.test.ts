import { describe, expect, it } from 'vitest'
import { BrowserAgentPageSessions } from './browser-agent-page-sessions'

describe('BrowserAgentPageSessions', () => {
  it('names the chat that drove the page, driven or not', () => {
    const sessions = new BrowserAgentPageSessions()
    expect(sessions.record('page-1', 'chat-a')).toBe(true)
    expect(sessions.rowFields('page-1', 'act-1')).toEqual({
      agentDriving: true,
      agentDrivingActivityId: 'act-1',
      agentSessionId: 'chat-a'
    })
    // The agent's idle window ended: the mark goes, the chat stays.
    expect(sessions.rowFields('page-1', undefined)).toEqual({ agentSessionId: 'chat-a' })
  })

  it('reports a change only when another chat drives the page', () => {
    const sessions = new BrowserAgentPageSessions()
    sessions.record('page-1', 'chat-a')
    expect(sessions.record('page-1', 'chat-a')).toBe(false)
    expect(sessions.record('page-1', 'chat-b')).toBe(true)
    expect(sessions.rowFields('page-1', undefined)).toEqual({ agentSessionId: 'chat-b' })
  })

  it('drops the chat when an agent no chat named drives the page', () => {
    const sessions = new BrowserAgentPageSessions()
    sessions.record('page-1', 'chat-a')
    expect(sessions.record('page-1', undefined)).toBe(true)
    expect(sessions.rowFields('page-1', 'act-1')).toEqual({
      agentDriving: true,
      agentDrivingActivityId: 'act-1'
    })
    expect(sessions.record('page-1', undefined)).toBe(false)
  })

  it('forgets a closed page', () => {
    const sessions = new BrowserAgentPageSessions()
    sessions.record('page-1', 'chat-a')
    sessions.record('page-2', 'chat-a')
    sessions.forget('page-1')
    expect(sessions.rowFields('page-1', undefined)).toEqual({})
    expect(sessions.rowFields('page-2', undefined)).toEqual({ agentSessionId: 'chat-a' })
  })
})
