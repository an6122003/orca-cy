// A chat Orca runs in one of its workspaces (`~/orca/workspaces/<project>/<name>`) is a git
// worktree of the project's main checkout. Claude Desktop files its own worktree sessions under
// the main checkout (`originCwd`, `folderPlace.origin`), but one it imports gets the workspace
// folder, so Desktop listed it under the workspace's name ("snakehead"). This files such a record
// the way Desktop files its own; every other field is written back as read.
//
// Desktop keeps the records it has open in memory and writes them back over a change made under
// it, so a record is filed again whenever its file changes (see claude-desktop-session-index.ts);
// it stays filed once Desktop next loads it from disk.

import { readFile, realpath, rename, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isRecord, stringField } from './claude-desktop-record'

const ORCA_WORKSPACE = /[\\/]orca[\\/]workspaces[\\/]/
// A linked worktree's `.git` file: `gitdir: <main checkout>/.git/worktrees/<name>`.
const WORKTREE_GITDIR = /^gitdir:\s*(.+?)[\\/]\.git[\\/]worktrees[\\/][^\\/]+[\\/]?\s*$/m

function trimmed(path: string): string {
  return path.replace(/[\\/]+$/, '') || path
}

/** The workspace folder of a record still filed under it; null when filed already or when it is
 *  no Orca workspace. */
function unfiledWorkspace(record: Record<string, unknown>): string | null {
  const cwd = stringField(record, 'cwd')
  const origin = stringField(record, 'originCwd') ?? cwd
  return cwd && origin && ORCA_WORKSPACE.test(cwd) && trimmed(origin) === trimmed(cwd) ? cwd : null
}

/** The main checkout an Orca workspace record should be filed under, from Desktop's own git
 *  anchors; null when it is filed already, is no Orca workspace, or has no anchors yet. */
export function mainCheckoutForRecord(record: Record<string, unknown>): string | null {
  const cwd = unfiledWorkspace(record)
  if (!cwd) {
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

/** The main checkout named by a worktree's `.git` file, for a record Desktop has not anchored. */
export function mainCheckoutFromGitFile(text: string): string | null {
  const match = WORKTREE_GITDIR.exec(text)
  return match?.[1] ? trimmed(match[1]) : null
}

async function mainCheckoutFor(record: Record<string, unknown>): Promise<string | null> {
  const anchored = mainCheckoutForRecord(record)
  if (anchored) {
    return anchored
  }
  const cwd = unfiledWorkspace(record)
  if (!cwd) {
    return null
  }
  const gitFile = await readFile(join(cwd, '.git'), 'utf8').catch(() => null)
  return gitFile ? mainCheckoutFromGitFile(gitFile) : null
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

/** Files the Desktop record read from `path` at `mtimeMs` under its project when it is an Orca
 *  workspace chat still filed under the workspace. Leaves it when Desktop has written it since the
 *  read, so nothing Desktop wrote is lost. Resolves to whether it changed the file. */
export async function fileRecordUnderProject(
  path: string,
  record: unknown,
  mtimeMs: number
): Promise<boolean> {
  if (!isRecord(record)) {
    return false
  }
  const main = await mainCheckoutFor(record)
  if (!main) {
    return false
  }
  const real = await realpath(main).catch(() => main)
  const now = await stat(path).catch(() => null)
  if (!now || now.mtimeMs !== mtimeMs) {
    return false
  }
  const temp = `${path}.orca-${process.pid}-${Date.now()}.tmp`
  await writeFile(temp, JSON.stringify(recordFiledUnder(record, main, real)), {
    encoding: 'utf8',
    mode: now.mode & 0o777
  })
  await rename(temp, path)
  return true
}
