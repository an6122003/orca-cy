import { describe, expect, it } from 'vitest'
import { agentJournalItemKey } from '../../../../shared/agent-session/journal/agent-session-journal-item-key'
import type { AgentJournalItemBody } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import { readAgentJournalTurn } from '../../../../shared/agent-session/lifecycle/records/agent-session-turn-record'
import { createClaudeJournalTranslator } from './claude-structured-journal-translation'
import { CLAUDE_VIEWER_PROMPT_KEY } from './claude-viewer-prompt'

const SESSION = '00000000-0000-4000-8000-00000000c1a1'

function harness() {
  const items = new Map<string, AgentJournalItemBody>()
  const translator = createClaudeJournalTranslator({
    sink: {
      appendItem: (identity, body) => void items.set(agentJournalItemKey(identity), body),
      appendTombstone: () => {},
      publish: () => {}
    }
  })
  let at = 1_000
  const emit = (message: Record<string, unknown>): void => {
    at += 10
    translator.handle({
      type: 'message',
      sessionId: 'chat',
      message: { session_id: SESSION, parent_tool_use_id: null, ...message },
      observedAt: at
    })
  }
  const prompt = (uuid: string, content: unknown, marked = true): void =>
    emit({
      type: 'user',
      uuid,
      message: { role: 'user', content },
      ...(marked ? { [CLAUDE_VIEWER_PROMPT_KEY]: true } : {})
    })
  return {
    emit,
    prompt,
    bubbles: () =>
      [...items.values()].flatMap((body) =>
        body.kind === 'message' && body.role === 'user'
          ? [body.blocks.map((block) => (block.type === 'text' ? block.text : block.type)).join()]
          : []
      ),
    turns: () => [...items.values()].flatMap((body) => readAgentJournalTurn(body) ?? [])
  }
}

describe('another person’s prompt in a cloud session', () => {
  it('shows as a bubble and starts the turn its reply belongs to', () => {
    const chat = harness()
    chat.prompt('p1', 'hello from the Claude app')
    expect(chat.bubbles()).toEqual(['hello from the Claude app'])
    expect(chat.turns()).toMatchObject([{ state: 'running' }])
    chat.emit({
      type: 'assistant',
      uuid: 'a1',
      message: { id: 'm1', role: 'assistant', content: [{ type: 'text', text: 'hi' }] }
    })
    expect(chat.turns()).toHaveLength(1)
  })

  it('joins a running turn instead of ending it', () => {
    const chat = harness()
    chat.prompt('p1', 'first')
    chat.prompt('p2', [{ type: 'text', text: 'and another thing' }])
    expect(chat.bubbles()).toEqual(['first', 'and another thing'])
    expect(chat.turns()).toMatchObject([{ state: 'running' }])
  })

  it('still shows a prompt that is only an uploaded picture', () => {
    const chat = harness()
    chat.prompt('p1', [
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } }
    ])
    expect(chat.bubbles()).toHaveLength(1)
  })

  it('leaves an unmarked echo to the submission that owns it', () => {
    const chat = harness()
    chat.prompt('p1', 'sent from here', false)
    expect(chat.bubbles()).toEqual([])
  })
})
