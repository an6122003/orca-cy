// A chat Orca runs in one of its workspaces (`~/orca/workspaces/<project>/<name>`) is a git
// worktree of the project's main checkout. Claude Desktop files its own worktree sessions under
// the main checkout (`originCwd`, `folderPlace.origin`), but one it imports gets the workspace
// folder, so Desktop listed it under the workspace's name ("snakehead"). This files such a record
// the way Desktop files its own; every other field is written back as read.

import { readdir, readFile, realpath, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isRecord, stringField } from './claude-desktop-record'
import { recordIsForSession } from './claude-desktop-archive'
import { claudeDesktopProfilePath, listClaudeDesktopProfiles } from './claude-desktop-session-index'

const ORCA_WORKSPACE = /[\\/]orca[\\/]workspaces[\\/]/

function trimmed(path: string): string {
  return path.replace(/[\\/]+$/, '') || path
}

/** The main checkout an Orca workspace record should be filed under; null when it is filed
 *  already or is no Orca workspace. Desktop's own git anchors name it. */
export function mainCheckoutForRecord(record: Record<string, unknown>): string | null {
  const cwd = stringField(record, 'cwd')
  const origin = stringField(record, 'originCwd') ?? cwd
  if (!cwd || !origin || !ORCA_WORKSPACE.test(cwd) || trimmed(origin) !== trimmed(cwd)) {
    return null
  }
  const anchors = Array.isArray(record.gitAnchors) ? record.gitAnchors : []
  for (const anchor of anchors) {
    const root = isRecord(anchor) ? stringField(anchor, 'gitRoot') : null
    const common = isRecord(anchor) ? stringField(anchor, 'commonDir') : null
    if (root && common && trimmed(root) !== trimmed(cwd)) {
      if (trimmed(common) === `${trimmed(root)}/.git`) {
        return trimmed(root)
      }
    }
  }
  return null
}

/** The record filed under `root`, as Desktop files a worktree session it made itself. */
export function recordFiledUnder(
  record: Record<string, unknown>,
  root: string,
  realRoot: string
): Record<string, unknown> {
  const place = isRecord(record.folderPlace) ? record.folderPlace : {}
  return {
    ...record,
    originCwd: root,
    folderPlace: { ...place, origin: { cwd: root, realPath: realRoot } }
  }
}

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

/** Files Orca workspace sessions under their project in every Desktop profile: only `sessionId`'s
 *  records when given. Resolves to how many records changed. */
export async function fileOrcaWorkspaceSessionsInDesktop(sessionId?: string): Promise<number> {
  let changed = 0
  for (const profile of await listClaudeDesktopProfiles()) {
    const root = join(claudeDesktopProfilePath(profile.id), 'claude-code-sessions')
    for (const account of await dirs(root)) {
      for (const org of await dirs(join(root, account))) {
        const folder = join(root, account, org)
        const names = await readdir(folder).catch(() => [])
        for (const name of names) {
          if (!name.startsWith('local_') || !name.endsWith('.json')) {
            continue
          }
          const path = join(folder, name)
          const record: unknown = await readFile(path, 'utf8')
            .then((text) => JSON.parse(text))
            .catch(() => null)
          if (!isRecord(record) || (sessionId && !recordIsForSession(record, sessionId))) {
            continue
          }
          const main = mainCheckoutForRecord(record)
          if (!main) {
            continue
          }
          const real = await realpath(main).catch(() => main)
          await writeAtomically(path, JSON.stringify(recordFiledUnder(record, main, real)))
          changed += 1
        }
      }
    }
  }
  return changed
}
