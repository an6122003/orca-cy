import { describe, expect, it } from 'vitest'
import {
  isClaudeArtifactUrl,
  nativeChatClaudeArtifacts,
  readClaudeArtifactMcpPublish,
  readClaudeArtifactPublish
} from './native-chat-claude-artifacts'
import type { NativeChatBlock, NativeChatToolCallBlock } from '../native-chat-types'

const PUBLISHED =
  'Published /tmp/work/page/index.html at https://claude.ai/artifact/JRqDsRqkrs2LytzHu6GyMN (Version 6, version id 1795568445-5f1a)\n\nLive subscription: …'

describe('readClaudeArtifactPublish', () => {
  it('reads the URL, file name and version of a publish', () => {
    expect(readClaudeArtifactPublish(PUBLISHED)).toEqual({
      url: 'https://claude.ai/artifact/JRqDsRqkrs2LytzHu6GyMN',
      title: null,
      fileName: 'index.html',
      version: 6
    })
  })

  it('ignores answers that did not publish', () => {
    expect(
      readClaudeArtifactPublish(
        '20 published artifacts:\n- (mine) Deck — https://claude.ai/artifact/WuE6QLxo2pN3j8fFvEYcrf'
      )
    ).toBeNull()
  })
})

describe('nativeChatClaudeArtifacts', () => {
  const call = (callId: string): NativeChatToolCallBlock => ({
    type: 'tool-call',
    name: 'Artifact',
    input: { action: 'publish' },
    callId,
    state: 'completed'
  })
  const result = (callId: string, output: string, isError = false): NativeChatBlock => ({
    type: 'tool-result',
    callId,
    output,
    isError
  })

  it('keeps one card per page, at its newest version', () => {
    const again = PUBLISHED.replace('Version 6', 'Version 7')
    expect(
      nativeChatClaudeArtifacts([call('a'), result('a', PUBLISHED), call('b'), result('b', again)])
    ).toEqual([
      {
        url: 'https://claude.ai/artifact/JRqDsRqkrs2LytzHu6GyMN',
        title: null,
        fileName: 'index.html',
        version: 7
      }
    ])
  })

  it('skips failed calls and other tools', () => {
    const other: NativeChatBlock = { ...call('c'), name: 'Bash' }
    expect(
      nativeChatClaudeArtifacts([
        call('a'),
        result('a', PUBLISHED, true),
        other,
        result('c', PUBLISHED)
      ])
    ).toEqual([])
  })
})

describe('claude-artifacts MCP publishes', () => {
  const output =
    '{"contract":"0.0.0","history":["1796905938-42c1"],"read":"owner","seq":2,"slug":"9acd5393-2129-4f3c-8ed0-7e2330c667e7","title":"Topic 2 \\"team\\" briefing","url":"https://claude.ai/artifact/L7hwSRe2wmYGjtgpAK5DjL"}'

  it('reads url, title and version from the JSON answer', () => {
    expect(readClaudeArtifactMcpPublish(output)).toEqual({
      url: 'https://claude.ai/artifact/L7hwSRe2wmYGjtgpAK5DjL',
      title: 'Topic 2 "team" briefing',
      fileName: null,
      version: 2
    })
  })

  it('shows a card for publish_files calls', () => {
    const block: NativeChatToolCallBlock = {
      type: 'tool-call',
      name: 'mcp__claude-artifacts__publish_files',
      input: {},
      callId: 'm',
      state: 'completed'
    }
    expect(
      nativeChatClaudeArtifacts([block, { type: 'tool-result', callId: 'm', output }]).map(
        (artifact) => artifact.url
      )
    ).toEqual(['https://claude.ai/artifact/L7hwSRe2wmYGjtgpAK5DjL'])
  })
})

describe('isClaudeArtifactUrl', () => {
  it('matches artifact pages only', () => {
    expect(isClaudeArtifactUrl('https://claude.ai/artifact/JRqDsRqkrs2LytzHu6GyMN')).toBe(true)
    expect(isClaudeArtifactUrl('https://claude.ai/artifact/JRqDsRqkrs2LytzHu6GyMN?v=2')).toBe(true)
    expect(
      isClaudeArtifactUrl('https://claude.ai/code/artifact/9acd5393-2129-4f3c-8ed0-7e2330c667e7')
    ).toBe(true)
    expect(isClaudeArtifactUrl('https://claude.ai/code')).toBe(false)
    expect(isClaudeArtifactUrl('https://evil.example/https://claude.ai/artifact/x')).toBe(false)
  })
})
