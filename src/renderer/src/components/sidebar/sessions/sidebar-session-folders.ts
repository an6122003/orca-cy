// Sessions whose folder is gone (a removed worktree, a deleted scratch folder) leave the sidebar.
import { useEffect, useMemo, useState } from 'react'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { PATH_EXISTENCE_BATCH_MAX } from '../../../../../shared/file-access/path-existence-batch'

// Folders vanish while Orca is in the background, so coming back rechecks them, at most this often.
const RECHECK_MS = 60_000
const NO_FOLDERS: ReadonlySet<string> = new Set()

/** The folders of this computer's sessions; a remote host's folders can't be checked from here. */
export function localSessionFolders(sessions: readonly AiVaultSession[]): string[] {
  const folders = new Set<string>()
  for (const session of sessions) {
    const cwd = session.cwd?.trim()
    if (cwd && session.executionHostId === LOCAL_EXECUTION_HOST_ID) {
      folders.add(cwd)
    }
  }
  return [...folders].sort()
}

/** Whether a session ran in a folder that no longer exists; one not checked yet stays. */
export function isInMissingFolder(
  session: AiVaultSession,
  missingFolders: ReadonlySet<string>
): boolean {
  const cwd = session.cwd?.trim()
  return Boolean(cwd) && session.executionHostId === LOCAL_EXECUTION_HOST_ID
    ? missingFolders.has(cwd ?? '')
    : false
}

/** The home folder (`~`, `/Users/me`, `/home/me`, `C:\Users\me`): sessions started there aren't
 *  about any project, so the sidebar leaves that folder out. */
export function isHomeFolder(folder: string | null | undefined): boolean {
  const path = folder?.trim().replace(/[\\/]+$/, '')
  if (!path) {
    return false
  }
  return (
    path === '~' ||
    path === '/root' ||
    /^\/(Users|home)\/[^/]+$/.test(path) ||
    /^[A-Za-z]:[\\/]Users[\\/][^\\/]+$/.test(path)
  )
}

const BOT_FOLDER = /[\\/]\.orca[\\/]bots([\\/]|$)/

/** A bot's own folder (`~/.orca/bots/<bot>`): its chats and Look around runs belong to the Bots
 *  section, not to a project. */
export function isBotFolder(folder: string | null | undefined): boolean {
  return Boolean(folder && BOT_FOLDER.test(folder))
}

/** Asks which folders exist, in the batches the shell allows; a refused folder counts as there. */
export async function findMissingFolders(
  folders: readonly string[],
  pathsExist: (paths: string[]) => Promise<(boolean | { error: string })[]>
): Promise<Set<string>> {
  const missing = new Set<string>()
  for (let start = 0; start < folders.length; start += PATH_EXISTENCE_BATCH_MAX) {
    const batch = folders.slice(start, start + PATH_EXISTENCE_BATCH_MAX)
    const answers = await pathsExist(batch)
    batch.forEach((folder, index) => {
      if (answers[index] === false) {
        missing.add(folder)
      }
    })
  }
  return missing
}

/** The session folders that are gone, rechecked when the sessions change or Orca comes back. */
export function useMissingSessionFolders(sessions: readonly AiVaultSession[]): ReadonlySet<string> {
  const foldersKey = useMemo(() => localSessionFolders(sessions).join('\n'), [sessions])
  const [missing, setMissing] = useState<ReadonlySet<string>>(NO_FOLDERS)
  const [checkTick, setCheckTick] = useState(0)

  useEffect(() => {
    let lastFocus = Date.now()
    const onFocus = (): void => {
      if (Date.now() - lastFocus >= RECHECK_MS) {
        lastFocus = Date.now()
        setCheckTick((tick) => tick + 1)
      }
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  useEffect(() => {
    const pathsExist = window.api?.shell?.pathsExist
    const folders = foldersKey ? foldersKey.split('\n') : []
    if (!pathsExist || folders.length === 0) {
      return undefined
    }
    let cancelled = false
    findMissingFolders(folders, pathsExist)
      .then((found) => {
        if (!cancelled) {
          setMissing((current) =>
            current.size === found.size && [...found].every((folder) => current.has(folder))
              ? current
              : found
          )
        }
      })
      .catch(() => {
        // Without an answer every session stays listed.
      })
    return () => {
      cancelled = true
    }
  }, [foldersKey, checkTick])

  return missing
}
