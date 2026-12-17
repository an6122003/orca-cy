import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { isSubagentBlock } from '../../../../shared/native-chat/native-chat-types'
import { prepareLegacyTranscriptImport } from './journal-legacy-import'

const SESSION = '00000000-0000-4000-8000-000000000002'
let dir: string | undefined
afterEach(async () => {
  if (dir) {
    await rm(dir, { recursive: true, force: true })
  }
})

const row = (uuid: string, second: number, fields: Record<string, unknown>) => ({
  uuid,
  sessionId: SESSION,
  timestamp: new Date(Date.UTC(2026, 11, 1, 0, 0, second)).toISOString(),
  isSidechain: false,
  ...fields
})
const side = (uuid: string, second: number, caller: string, fields: Record<string, unknown>) =>
  row(uuid, second, { isSidechain: true, parent_tool_use_id: caller, ...fields })
const spawn = (id: string, description: string, subagentType: string) => ({
  type: 'tool_use',
  id,
  name: 'Agent',
  input: { description, prompt: `Do: ${description}`, subagent_type: subagentType }
})

async function importRows(rows: Record<string, unknown>[]) {
  dir = await mkdtemp(join(tmpdir(), 'orca-claude-subagent-import-'))
  const filePath = join(dir, `${SESSION}.jsonl`)
  await writeFile(filePath, `${rows.map((entry) => JSON.stringify(entry)).join('\n')}\n`)
  const result = await prepareLegacyTranscriptImport({
    agent: 'claude',
    sessionId: SESSION,
    options: { filePath }
  })
  if (!result.ok) {
    throw new Error(result.error)
  }
  return result.items
}

it('shows a remote subagent as the live chat does: a card, then its own rows inside it', async () => {
  const items = await importRows([
    row('u1', 0, { type: 'user', message: { role: 'user', content: 'Find the bug' } }),
    row('a1', 1, {
      type: 'assistant',
      message: { id: 'm1', role: 'assistant', content: [spawn('call-1', 'Search code', 'Explore')] }
    }),
    side('s1', 2, 'call-1', { type: 'user', message: { role: 'user', content: 'Do: Search' } }),
    side('s2', 3, 'call-1', {
      type: 'assistant',
      message: {
        id: 'm2',
        model: 'claude-haiku-5-5',
        role: 'assistant',
        content: [spawn('call-2', 'Read parser', 'general-purpose')]
      }
    }),
    side('g1', 4, 'call-2', {
      type: 'assistant',
      message: { id: 'm3', role: 'assistant', content: [{ type: 'text', text: 'parser.ts:42' }] }
    }),
    side('s3', 5, 'call-1', {
      type: 'assistant',
      message: { id: 'm4', role: 'assistant', content: [{ type: 'text', text: 'It is in parser' }] }
    }),
    row('r1', 6, {
      type: 'user',
      message: {
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: 'call-1', content: 'parser.ts' }]
      }
    }),
    row('a2', 7, {
      type: 'assistant',
      message: { id: 'm5', role: 'assistant', content: [{ type: 'text', text: 'Fixed it' }] }
    })
  ])
  const shown = items.map((item) => ({
    agentId: item.agentId,
    parentAgentId: item.parentAgentId,
    card: item.body.kind === 'message' ? item.body.blocks.find(isSubagentBlock) : undefined
  }))
  const cards = shown.flatMap(({ card }) => (card ? [card] : []))
  expect(cards).toMatchObject([
    {
      id: 'call-1',
      label: 'Search code',
      agentType: 'Explore',
      model: 'claude-haiku-5-5',
      lastMessage: 'It is in parser',
      state: 'completed',
      startedAt: Date.UTC(2026, 11, 1, 0, 0, 1),
      settledAt: Date.UTC(2026, 11, 1, 0, 0, 6)
    },
    { id: 'call-2', label: 'Read parser', parentId: 'call-1', lastMessage: 'parser.ts:42' }
  ])
  // The chat's own rows stay at the root; each subagent's rows carry its id.
  expect(shown.map(({ agentId, parentAgentId }) => [agentId, parentAgentId])).toEqual([
    [undefined, undefined], // Find the bug
    [undefined, undefined], // the Agent call
    [undefined, undefined], // card for call-1, at the root
    ['call-1', undefined], // its task
    ['call-1', undefined], // card for call-2, inside call-1
    ['call-1', undefined], // call-1's Agent call
    ['call-2', 'call-1'], // call-2's reply
    ['call-1', undefined], // call-1's reply
    [undefined, undefined], // the call's result
    [undefined, undefined] // Fixed it
  ])
})

it('leaves a transcript without subagent rows as it was', async () => {
  const items = await importRows([
    row('u1', 0, { type: 'user', message: { role: 'user', content: 'Find the bug' } }),
    row('a1', 1, {
      type: 'assistant',
      message: { id: 'm1', role: 'assistant', content: [spawn('call-1', 'Search code', 'Explore')] }
    }),
    row('r1', 2, {
      type: 'user',
      message: {
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: 'call-1', content: 'done' }]
      }
    })
  ])
  expect(items.some((item) => item.agentId !== undefined)).toBe(false)
  expect(
    items.some(
      (item) => item.body.kind === 'message' && item.body.blocks.some((b) => isSubagentBlock(b))
    )
  ).toBe(false)
})
