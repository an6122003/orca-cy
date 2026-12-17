// A bot's `memory/sessions.md`, which its `agent-sessions` skill reads: `- folder:` lines under
// `## My folders` make every session in those folders the bot's, `- session:` lines under
// `## Attached` are sessions the owner gave it. Keep the format in step with sessions.py.

const FOLDER_LINE = /^\s*-\s*folder:\s*`?([^`]+?)`?\s*$/
const SESSION_LINE = /^\s*-\s*session:\s*(\S+)\s+([0-9a-f-]{36})\b(.*)$/i

export type BotAttachedSession = { agent: string; id: string; title: string }
export type BotSessionsFile = { folders: string[]; attached: BotAttachedSession[] }

export const NEW_BOT_SESSIONS_FILE = `# My sessions

AI sessions from Claude Desktop, Claude Code, Codex and Orca that are mine. Skill: \`agent-sessions\`.

## My folders
A session whose folder is inside one of these is mine automatically (\`*\` matches anything).

## Attached
Other sessions the owner gave me, one line each: \`- session: <claude|codex> <id> — <title> — <why> (added YYYY-MM-DD)\`.
`

export function parseBotSessionsFile(text: string): BotSessionsFile {
  const folders: string[] = []
  const attached: BotAttachedSession[] = []
  for (const line of text.split(/\r?\n/)) {
    const folder = FOLDER_LINE.exec(line)?.[1]?.trim()
    if (folder) {
      folders.push(folder)
      continue
    }
    const session = SESSION_LINE.exec(line)
    if (session) {
      const title = (session[3] ?? '').replace(/^\s*—\s*/, '').split(' — ')[0] ?? ''
      attached.push({
        agent: session[1] ?? '',
        id: (session[2] ?? '').toLowerCase(),
        title: title.replace(/\s*\(added \d{4}-\d{2}-\d{2}\)\s*$/, '').trim()
      })
    }
  }
  return { folders, attached }
}

/** Adds `folder` at the end of `## My folders` (made when missing); a listed one stays once. */
export function withBotFolderAdded(text: string, folder: string): string {
  const lines = text.replace(/\n+$/, '').split(/\r?\n/)
  if (lines.some((line) => FOLDER_LINE.exec(line)?.[1]?.trim() === folder)) {
    return text
  }
  const added = `- folder: \`${folder}\``
  const heading = lines.findIndex((line) => line.trim().toLowerCase() === '## my folders')
  if (heading === -1) {
    return `${[...lines, '', '## My folders', added].join('\n')}\n`
  }
  let end = heading + 1
  while (end < lines.length && !lines[end]?.startsWith('## ')) {
    end += 1
  }
  while (end > heading + 1 && lines[end - 1]?.trim() === '') {
    end -= 1
  }
  return `${[...lines.slice(0, end), added, ...lines.slice(end)].join('\n')}\n`
}

export function withBotFolderRemoved(text: string, folder: string): string {
  return text
    .split(/\r?\n/)
    .filter((line) => FOLDER_LINE.exec(line)?.[1]?.trim() !== folder)
    .join('\n')
}

export function withBotSessionRemoved(text: string, sessionId: string): string {
  const id = sessionId.toLowerCase()
  return text
    .split(/\r?\n/)
    .filter((line) => SESSION_LINE.exec(line)?.[2]?.toLowerCase() !== id)
    .join('\n')
}

/** `~/…` for a path under `home`, as the bots' file writes folders. */
export function tildePath(path: string, home: string | null): string {
  return home && (path === home || path.startsWith(`${home}/`))
    ? `~${path.slice(home.length)}`
    : path
}

/** The user's home from a bot's home folder (`<home>/.orca/bots/<bot>`). */
export function homeFromBotFolder(folderPath: string): string | null {
  return /^(.*)\/\.orca\/bots\/[^/]+\/?$/.exec(folderPath)?.[1] ?? null
}

function globToRegExp(pattern: string): RegExp {
  let out = ''
  for (const char of pattern) {
    out += char === '*' ? '.*' : char === '?' ? '.' : char.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp(`^${out}$`)
}

/** Whether `cwd` or a folder above it matches one pattern, as sessions.py's fnmatch does. */
export function inBotFolders(
  cwd: string | null,
  patterns: readonly string[],
  home: string | null
): boolean {
  if (!cwd || patterns.length === 0) {
    return false
  }
  const expanded = patterns.map((pattern) =>
    globToRegExp(
      (home && pattern.startsWith('~/') ? `${home}${pattern.slice(1)}` : pattern).replace(
        /\/+$/,
        ''
      )
    )
  )
  let path = cwd.replace(/\/+$/, '')
  while (path && path !== '/') {
    const current = path
    if (expanded.some((re) => re.test(current))) {
      return true
    }
    path = path.slice(0, path.lastIndexOf('/'))
  }
  return false
}
