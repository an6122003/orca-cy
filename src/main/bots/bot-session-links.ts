import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { CLAUDE_SESSION_ID_PATTERN } from '../../shared/claude-desktop/claude-desktop-session-types'

/** The bots' `agent-sessions` skill reads this file: `- session: <agent> <id> — <title> …` lines
 *  under `## Attached` are sessions the owner gave the bot. Keep the format in step with it. */
export function botSessionsFilePath(botHome: string): string {
  return join(botHome, 'memory', 'sessions.md')
}

const ATTACHED_HEADING = '## attached'
const SESSION_LINE = /^\s*-\s*session:\s*\S+\s+([0-9a-f-]{36})\b/i

const NEW_FILE = `# My sessions

AI sessions from Claude Desktop, Claude Code, Codex and Orca that are mine. Skill: \`agent-sessions\`.

## My folders
A session whose folder is inside one of these is mine automatically (\`*\` matches anything).

## Attached
Other sessions the owner gave me, one line each: \`- session: <claude|codex> <id> — <title> — <why> (added YYYY-MM-DD)\`.
`

async function readLines(path: string): Promise<string[] | null> {
  try {
    return (await readFile(path, 'utf8')).split(/\r?\n/)
  } catch {
    return null
  }
}

export async function listBotSessionIds(botHome: string): Promise<string[]> {
  const lines = (await readLines(botSessionsFilePath(botHome))) ?? []
  return lines.flatMap((line) => {
    const id = SESSION_LINE.exec(line)?.[1]
    return id ? [id.toLowerCase()] : []
  })
}

const FOLDER_LINE = /^\s*-\s*folder:\s*`?([^`]+?)`?\s*$/

/** The `- folder:` patterns under `## My folders`, with `~/` expanded to the home folder. */
export async function listBotFolders(botHome: string, home = homedir()): Promise<string[]> {
  const lines = (await readLines(botSessionsFilePath(botHome))) ?? []
  return lines.flatMap((line) => {
    const folder = FOLDER_LINE.exec(line)?.[1]?.trim()
    if (!folder) {
      return []
    }
    return [folder === '~' || folder.startsWith('~/') ? `${home}${folder.slice(1)}` : folder]
  })
}

function oneLine(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').replace(/—/g, '-').trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

export function withSessionAttached(
  lines: readonly string[],
  entry: { agent: string; sessionId: string; title: string; addedOn: string }
): string[] {
  const id = entry.sessionId.toLowerCase()
  if (lines.some((line) => SESSION_LINE.exec(line)?.[1]?.toLowerCase() === id)) {
    return [...lines]
  }
  const title = oneLine(entry.title, 70) || 'Untitled session'
  const added = `- session: ${entry.agent} ${id} — ${title} (added ${entry.addedOn})`
  const next = lines.filter((line) => line.trim() !== '(none yet)')
  while (next.length > 0 && next.at(-1)?.trim() === '') {
    next.pop()
  }
  const heading = next.findIndex((line) => line.trim().toLowerCase() === ATTACHED_HEADING)
  if (heading === -1) {
    return [...next, '', '## Attached', added]
  }
  let end = heading + 1
  while (end < next.length && !next[end]?.startsWith('## ')) {
    end += 1
  }
  while (end > heading + 1 && next[end - 1]?.trim() === '') {
    end -= 1
  }
  return [...next.slice(0, end), added, ...next.slice(end)]
}

export function withSessionDetached(lines: readonly string[], sessionId: string): string[] {
  const id = sessionId.toLowerCase()
  return lines.filter((line) => SESSION_LINE.exec(line)?.[1]?.toLowerCase() !== id)
}

export async function setBotSessionAttached(
  botHome: string,
  entry: { agent: string; sessionId: string; title: string },
  attached: boolean
): Promise<void> {
  if (!CLAUDE_SESSION_ID_PATTERN.test(entry.sessionId) || !/^[a-z0-9-]+$/i.test(entry.agent)) {
    throw new Error('Not a session the bots can read')
  }
  const path = botSessionsFilePath(botHome)
  const lines = (await readLines(path)) ?? NEW_FILE.split('\n')
  const addedOn = new Date().toISOString().slice(0, 10)
  const next = attached
    ? withSessionAttached(lines, { ...entry, addedOn })
    : withSessionDetached(lines, entry.sessionId)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, `${next.join('\n').replace(/\n+$/, '')}\n`, 'utf8')
}
