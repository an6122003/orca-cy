import { describe, expect, it } from 'vitest'
import { normalizeClaudeArtifactToolDefaultOn } from './native-chat-claude-artifact-tool'

describe('normalizeClaudeArtifactToolDefaultOn', () => {
  it('turns a saved old-default false on once', () => {
    expect(normalizeClaudeArtifactToolDefaultOn({ nativeChatClaudeArtifactTool: false })).toEqual({
      nativeChatClaudeArtifactTool: true,
      nativeChatClaudeArtifactToolDefaultedOn: true
    })
  })

  it('keeps a false chosen after the switch', () => {
    expect(
      normalizeClaudeArtifactToolDefaultOn({
        nativeChatClaudeArtifactTool: false,
        nativeChatClaudeArtifactToolDefaultedOn: true
      }).nativeChatClaudeArtifactTool
    ).toBe(false)
  })

  it('is on for a new profile', () => {
    expect(normalizeClaudeArtifactToolDefaultOn(undefined).nativeChatClaudeArtifactTool).toBe(true)
  })
})
