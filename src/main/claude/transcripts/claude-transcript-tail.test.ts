import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { readClaudeTranscriptTail } from './claude-transcript-tail'

const roots: string[] = []
afterEach(async () => {
  for (const root of roots.splice(0)) {
    await rm(root, { recursive: true, force: true })
  }
})

const row = (uuid: string, parentUuid: string | null, type: string, messageId?: string) => ({
  type,
  uuid,
  parentUuid,
  sessionId: 's',
  message: { ...(messageId ? { id: messageId } : {}), role: type, content: [] }
})

async function transcript(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'orca-claude-tail-'))
  roots.push(root)
  const path = join(root, 's.jsonl')
  const rows = [
    row('prompt', null, 'user'),
    row('block-0', 'prompt', 'assistant', 'msg_1'),
    row('block-1', 'block-0', 'assistant', 'msg_1'),
    row('result', 'block-1', 'user')
  ]
  await writeFile(path, `${rows.map((each) => JSON.stringify(each)).join('\n')}\n`)
  return path
}

// A streamed block saved mid-message may hold only its start: its whole message is read again, so
// the finished text replaces the partial one instead of being skipped as already saved.
it('reads a possibly partial saved message again, from its first row', async () => {
  const filePath = await transcript()
  const tail = await readClaudeTranscriptTail({
    filePath,
    leafUuid: '',
    throughMessage: 'msg_1',
    check: () => {}
  })
  expect(tail?.rows.map((each) => each.uuid)).toEqual(['block-0', 'block-1', 'result'])
  const afterRow = await readClaudeTranscriptTail({
    filePath,
    leafUuid: 'block-0',
    check: () => {}
  })
  expect(afterRow?.rows.map((each) => each.uuid)).toEqual(['block-1', 'result'])
})

// A remote session's subagent rows sit beside the chain: those of calls in the tail join it where
// they were written; an earlier call's stay with the part already read.
it('brings in the subagent rows of the tail’s own tool calls, nested ones too', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orca-claude-tail-'))
  roots.push(root)
  const filePath = join(root, 's.jsonl')
  const call = (uuid: string, parentUuid: string, id: string, caller?: string) => ({
    ...row(uuid, parentUuid, 'assistant'),
    ...(caller ? { isSidechain: true, parent_tool_use_id: caller } : {}),
    message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Agent', input: {} }] }
  })
  const side = (uuid: string, parentUuid: string | null, caller: string) => ({
    ...row(uuid, parentUuid, 'assistant'),
    isSidechain: true,
    parent_tool_use_id: caller
  })
  const rows = [
    row('p0', null, 'user'),
    call('c0', 'p0', 'agent-old'),
    side('old-1', null, 'agent-old'),
    row('r0', 'c0', 'user'),
    row('p1', 'r0', 'user'),
    call('c1', 'p1', 'agent-1'),
    side('s1', null, 'agent-1'),
    call('s2', 's1', 'agent-2', 'agent-1'),
    side('g1', null, 'agent-2'),
    side('x1', null, 'agent-unknown'),
    row('r1', 'c1', 'user')
  ]
  await writeFile(filePath, `${rows.map((each) => JSON.stringify(each)).join('\n')}\n`)
  const tail = await readClaudeTranscriptTail({ filePath, leafUuid: 'r0', check: () => {} })
  expect(tail?.rows.map((each) => each.uuid)).toEqual(['p1', 'c1', 's1', 's2', 'g1', 'r1'])
})
