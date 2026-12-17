// Archives a Claude Code session in every Claude Desktop profile that lists it, the way Desktop's
// own Archive does: the record gets `isArchived` and `archiveSetAtMs`, and its `local_…` id joins
// the folder's `archived-sessions.idx`. Every other field is written back as read.

import { readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isRecord, stringField } from './claude-desktop-record'
import { claudeDesktopProfilePath, listClaudeDesktopProfiles } from './claude-desktop-session-index'

const ARCHIVE_INDEX = 'archived-sessions.idx'

async function dirs(path: string): Promise<string[]> {
  try {
    return (await readdir(path, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  } catch {
    return []
  }
}

async function writeAtomically(path: string, text: string): Promise<void> {
  const temp = `${path}.orca-${process.pid}-${Date.now()}.tmp`
  await writeFile(temp, text, { encoding: 'utf8', mode: 0o600 })
  await rename(temp, path)
}

/** Whether a Desktop record is for `sessionId` (its current or an earlier Claude Code id). */
export function recordIsForSession(record: unknown, sessionId: string): boolean {
  if (!isRecord(record)) {
    return false
  }
  const id = sessionId.toLowerCase()
  const current = stringField(record, 'cliSessionId')?.toLowerCase()
  const previous = Array.isArray(record.previousCliSessionIds) ? record.previousCliSessionIds : []
  return current === id || previous.some((value) => String(value).toLowerCase() === id)
}

/** The archive index with `localId` added; null when it is there already or unreadable. */
export function withArchivedId(indexText: string | null, localId: string): string | null {
  let index: unknown = { v: 1, archived: [] }
  if (indexText !== null) {
    try {
      index = JSON.parse(indexText)
    } catch {
      return null
    }
  }
  if (!isRecord(index) || !Array.isArray(index.archived) || index.archived.includes(localId)) {
    return null
  }
  return JSON.stringify({ ...index, archived: [...index.archived, localId] })
}

/** Archives the session in each profile; resolves to how many Desktop records changed. */
export async function archiveClaudeDesktopSession(
  sessionId: string,
  now: number = Date.now()
): Promise<number> {
  let changed = 0
  for (const profile of await listClaudeDesktopProfiles()) {
    const root = join(claudeDesktopProfilePath(profile.id), 'claude-code-sessions')
    for (const account of await dirs(root)) {
      for (const org of await dirs(join(root, account))) {
        const folder = join(root, account, org)
        let names: string[] = []
        try {
          names = (await readdir(folder)).filter(
            (name) => name.startsWith('local_') && name.endsWith('.json')
          )
        } catch {
          continue
        }
        for (const name of names) {
          const path = join(folder, name)
          let record: unknown
          try {
            record = JSON.parse(await readFile(path, 'utf8'))
          } catch {
            continue
          }
          if (
            !isRecord(record) ||
            !recordIsForSession(record, sessionId) ||
            record.isArchived === true
          ) {
            continue
          }
          await writeAtomically(
            path,
            JSON.stringify({ ...record, isArchived: true, archiveSetAtMs: now })
          )
          changed += 1
          const localId = stringField(record, 'sessionId') ?? name.slice(0, -'.json'.length)
          const indexPath = join(folder, ARCHIVE_INDEX)
          const indexText = await readFile(indexPath, 'utf8').catch(() => null)
          const nextIndex = withArchivedId(indexText, localId)
          if (nextIndex !== null) {
            await writeAtomically(indexPath, nextIndex)
          }
        }
      }
    }
  }
  return changed
}
