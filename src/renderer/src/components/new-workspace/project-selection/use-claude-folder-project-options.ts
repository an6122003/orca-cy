import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { useRepos } from '@/store/repos/use-repository-catalog'
import type { NewWorkspaceProjectOption } from '@/lib/workspace/creation/new-workspace-project-options'
import type { ClaudeDesktopSessionEntry } from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import {
  claudeFolderFromOptionId,
  claudeFolderOption,
  claudeProjectFolders
} from './claude-project-folders'

const NO_SESSIONS: readonly ClaudeDesktopSessionEntry[] = []

function homeFolder(paths: readonly string[]): string | null {
  for (const path of paths) {
    const users = /^(\/Users\/[^/]+|\/home\/[^/]+)(?:\/|$)/.exec(path)?.[1]
    if (users) {
      return users
    }
  }
  return null
}

/** The picker's options plus the folders Claude works in, and a change handler that adds a picked
 *  Claude folder as an Orca project before selecting it. */
export function useClaudeFolderProjectOptions(
  options: readonly NewWorkspaceProjectOption[],
  onProjectChange: ((projectId: string) => void) | undefined
): {
  options: readonly NewWorkspaceProjectOption[]
  onProjectChange: (projectId: string) => void
} {
  const t = useTranslate()
  const repos = useRepos()
  const [sessions, setSessions] = useState(NO_SESSIONS)
  const [existing, setExisting] = useState<ReadonlySet<string> | null>(null)
  useEffect(() => {
    let cancelled = false
    void window.api?.sessionLinks
      ?.getClaudeDesktopIndex()
      .then((index) => !cancelled && setSessions(index.sessions))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])
  const repoPaths = useMemo(() => repos.map((repo) => repo.path), [repos])
  const home = homeFolder(repoPaths)
  const folders = useMemo(
    () => claudeProjectFolders(sessions, repoPaths, home),
    [home, repoPaths, sessions]
  )
  // A folder Claude no longer has on disk is left out.
  useEffect(() => {
    const pathsExist = window.api?.shell?.pathsExist
    if (!pathsExist || folders.length === 0) {
      return undefined
    }
    let cancelled = false
    void pathsExist(folders)
      .then((found) => {
        if (!cancelled) {
          setExisting(new Set(folders.filter((_, index) => found[index] === true)))
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [folders])
  const merged = useMemo(() => {
    const label = t('auto.components.new.workspace.projectCombobox.claudeDetail', 'Claude')
    const extra = folders
      .filter((folder) => existing?.has(folder) === true)
      .map((folder) => claudeFolderOption(folder, home, label))
    return extra.length === 0 ? options : [...options, ...extra]
  }, [existing, folders, home, options, t])

  const change = useCallback(
    (projectId: string): void => {
      const folder = claudeFolderFromOptionId(projectId)
      if (!folder) {
        onProjectChange?.(projectId)
        return
      }
      void useAppStore
        .getState()
        .addRepoPath(folder, 'git', { runtimeEnvironmentId: null })
        .then((repo) => {
          if (!repo) {
            return
          }
          const setup = useAppStore
            .getState()
            .projectHostSetups.find((entry) => entry.repoId === repo.id)
          onProjectChange?.(setup?.projectId ?? repo.id)
        })
        .catch((error: unknown) =>
          toast.error(
            t(
              'auto.components.new.workspace.projectCombobox.claudeAddFailed',
              'Could not add {{folder}}',
              { folder }
            ),
            {
              description: error instanceof Error ? error.message : String(error)
            }
          )
        )
    },
    [onProjectChange, t]
  )
  return { options: merged, onProjectChange: change }
}
