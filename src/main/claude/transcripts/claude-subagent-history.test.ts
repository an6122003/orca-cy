import { afterEach, expect, it } from 'vitest'
import type { AgentJournalRenderItem } from '../../../shared/agent-session/journal/agent-session-journal-types'
import { isSubagentBlock } from '../../../shared/native-chat/native-chat-types'
import { createClaudeAtRestHistoryReconciler } from './claude-at-rest-history'
import {
  BASE_CLAUDE_ROWS,
  claudePrompt,
  claudeReply,
  claudeRow,
  cleanupClaudeAtRestHarnesses,
  setupClaudeAtRestHarness as setup
} from './claude-at-rest-history.test-fixture'

afterEach(async () => {
  await cleanupClaudeAtRestHarnesses()
})

const CALL = 'toolu_agent_1'
const subagent = (uuid: string, parentUuid: string | null, s: number, rest: object) =>
  claudeRow(uuid, parentUuid, s, { isSidechain: true, parent_tool_use_id: CALL, ...rest })

// A remote session's transcript keeps its subagents beside the conversation, each row naming the
// tool call that started it; history shows them inside that call, as the live chat streamed them.
const ROWS = [
  ...BASE_CLAUDE_ROWS,
  claudePrompt('u1', 'd0', 10, 'Find the bug'),
  claudeRow('c1', 'u1', 11, {
    type: 'assistant',
    message: {
      id: 'msg-c1',
      role: 'assistant',
      content: [
        {
          type: 'tool_use',
          id: CALL,
          name: 'Agent',
          input: { description: 'Search the code', prompt: 'Look for it', subagent_type: 'Explore' }
        }
      ],
      stop_reason: 'tool_use'
    }
  }),
  subagent('s1', null, 12, { type: 'user', message: { role: 'user', content: 'Look for it' } }),
  subagent('s2', 's1', 13, {
    type: 'assistant',
    message: {
      id: 'msg-s2',
      role: 'assistant',
      content: [{ type: 'text', text: 'Subagent found it in parser.ts' }],
      stop_reason: 'end_turn'
    }
  }),
  claudeRow('r1', 'c1', 14, {
    type: 'user',
    message: {
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: CALL, content: 'It is in parser.ts' }]
    }
  }),
  claudeReply('a1', 'r1', 15, 'Fixed the bug in parser.ts'),
  claudeRow('d1', 'a1', 16, { type: 'system', subtype: 'turn_duration', durationMs: 6000 })
]

function textOf(item: AgentJournalRenderItem): string {
  return item.body.kind === 'message'
    ? item.body.blocks.map((block) => (block.type === 'text' ? block.text : '')).join('')
    : ''
}

it('imports a remote subagent’s messages inside the call that started it', async () => {
  const { view, journal, logger } = await setup({ rows: ROWS })
  await createClaudeAtRestHistoryReconciler().reconcile({ record: view, journal, logger })
  const frame = await journal.history({ direction: 'tail' })
  const items = frame.result.ok ? frame.result.page.items : []
  const roots = items.filter((item) => item.agentId === undefined)
  expect(roots.map(textOf)).toContain('Fixed the bug in parser.ts')
  // The subagent's task is not a prompt of the chat's own.
  expect(roots.map(textOf)).not.toContain('Look for it')
  expect(roots.map(textOf)).not.toContain('Subagent found it in parser.ts')
  const child = items.find((item) => textOf(item) === 'Subagent found it in parser.ts')
  expect(child).toMatchObject({ agentId: CALL, producerKind: 'agent' })
  const call = items.find((item) => item.body.kind === 'tool-call')
  expect(call?.agentId).toBeUndefined()
  // Its card, at the root, as the live chat writes one.
  const cards = items.flatMap((item) =>
    item.body.kind === 'message' ? item.body.blocks.filter(isSubagentBlock) : []
  )
  expect(cards).toMatchObject([
    {
      id: CALL,
      label: 'Search the code',
      agentType: 'Explore',
      state: 'completed',
      lastMessage: 'Subagent found it in parser.ts'
    }
  ])
})
