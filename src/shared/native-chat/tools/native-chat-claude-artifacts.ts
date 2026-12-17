// Claude publishes pages to claude.ai with its Artifact tool, which answers "Published <file> at
// <url> (Version N, …)", or, for some logins, with the claude-artifacts MCP tools, which answer
// JSON carrying url, title and seq. Chats show each published page as a card beside the chat.

import {
  isToolCallBlock,
  type NativeChatBlock,
  type NativeChatToolCallBlock
} from '../native-chat-types'
import { pairNativeChatToolResults } from './native-chat-tool-pairing'

export type NativeChatClaudeArtifact = {
  url: string
  /** The page's title, when the tool reported it. */
  title: string | null
  /** The published file's name, e.g. "index.html". */
  fileName: string | null
  version: number | null
}

const CLAUDE_ARTIFACT_TOOL = 'Artifact'
const MCP_PUBLISH_TOOL =
  /^mcp__(?:claude_ai_)?claude-artifacts(?:-[0-9a-f]{8})*__(?:publish_files|publish_version|edit_version)$/
const PUBLISHED =
  /^Published (.+?) at (https:\/\/claude\.ai\/artifact\/[\w-]+)(?: \(Version (\d+))?/
const ARTIFACT_URL = /^https:\/\/claude\.ai\/(?:artifact\/[\w-]+|code\/artifact\/[\w-]+)(?:[/?#]|$)/
const JSON_URL = /"url"\s*:\s*"(https:\/\/claude\.ai\/artifact\/[\w-]+)"/
const JSON_TITLE = /"title"\s*:\s*("(?:[^"\\]|\\.)*")/
const JSON_SEQ = /"seq"\s*:\s*(\d+)/

/** True for a claude.ai artifact page (any of its paths or query strings). */
export function isClaudeArtifactUrl(url: string): boolean {
  return ARTIFACT_URL.test(url)
}

/** Reads one Artifact tool answer; null for anything that did not publish (list, read, errors). */
export function readClaudeArtifactPublish(output: string): NativeChatClaudeArtifact | null {
  const match = PUBLISHED.exec(output.trimStart())
  if (!match) {
    return null
  }
  const fileName = match[1].split(/[\\/]/).pop()?.trim() || null
  return { url: match[2], title: null, fileName, version: match[3] ? Number(match[3]) : null }
}

function readJsonString(literal: string | undefined): string | null {
  if (!literal) {
    return null
  }
  try {
    const value: unknown = JSON.parse(literal)
    return typeof value === 'string' && value.trim() ? value.trim() : null
  } catch {
    return null
  }
}

/** Reads one claude-artifacts publish answer (JSON, possibly cut short); null without its URL. */
export function readClaudeArtifactMcpPublish(output: string): NativeChatClaudeArtifact | null {
  const url = JSON_URL.exec(output)?.[1]
  if (!url) {
    return null
  }
  const seq = JSON_SEQ.exec(output)?.[1]
  return {
    url,
    title: readJsonString(JSON_TITLE.exec(output)?.[1]),
    fileName: null,
    version: seq ? Number(seq) : null
  }
}

function publishReader(
  call: NativeChatToolCallBlock
): ((output: string) => NativeChatClaudeArtifact | null) | null {
  if (call.name === CLAUDE_ARTIFACT_TOOL) {
    return readClaudeArtifactPublish
  }
  const identity = call.mcpIdentity
  const isMcpPublish =
    MCP_PUBLISH_TOOL.test(call.name) ||
    (identity !== undefined &&
      /^claude[\s_-]?artifacts/i.test(identity.server) &&
      /^(?:publish[\s_]files|publish[\s_]version|edit[\s_]version)$/i.test(identity.tool))
  return isMcpPublish ? readClaudeArtifactMcpPublish : null
}

/** The pages a run published, newest version of each URL only, in the order first published. */
export function nativeChatClaudeArtifacts(
  blocks: readonly NativeChatBlock[]
): NativeChatClaudeArtifact[] {
  const calls = blocks.filter(isToolCallBlock).flatMap((call) => {
    const read = publishReader(call)
    return read ? [{ call, read }] : []
  })
  if (calls.length === 0) {
    return []
  }
  const { resultByCall } = pairNativeChatToolResults(blocks)
  const byUrl = new Map<string, NativeChatClaudeArtifact>()
  for (const { call, read } of calls) {
    const result = resultByCall.get(call)
    const published = result && !result.isError ? read(result.output) : null
    if (published) {
      byUrl.set(published.url, published)
    }
  }
  return [...byUrl.values()]
}
