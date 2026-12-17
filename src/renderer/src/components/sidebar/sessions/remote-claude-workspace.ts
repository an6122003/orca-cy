// The workspace on this computer a cloud session's chat opens in: the one on screen when it is
// here, else the one used last, else the home folder added as a folder project.

import { useAppStore } from '@/store/index'
import {
  selectFolderWorkspaces,
  selectWorktreesByRepo
} from '@/store/workspaces/catalog/workspace-record-fields'
import { structuredLaunchOwner } from '@/lib/agent-session/structured-agent-session-provisional-tab'
import { isWorktreeRetiredByRemoval } from '../../../../../shared/worktree/removal/removal-visibility'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'

export type RemoteChatWorkspace = { worktreeId: string; path: string }

type Row = RemoteChatWorkspace & {
  lastActivityAt: number
  isArchived?: boolean
  removing?: true
  removalRecorded?: true
}

function isLocal(worktreeId: string): boolean {
  return (
    structuredLaunchOwner({ route: 'structured-native-chat' }, worktreeId)?.executionHostId ===
    LOCAL_EXECUTION_HOST_ID
  )
}

function localRows(): Row[] {
  const state = useAppStore.getState()
  const worktrees: Row[] = Object.values(selectWorktreesByRepo(state) ?? {})
    .flat()
    .map((worktree) => ({ ...worktree, worktreeId: worktree.id }))
  const folders: Row[] = (selectFolderWorkspaces(state) ?? []).map((workspace) => ({
    worktreeId: folderWorkspaceKey(workspace.id),
    path: workspace.folderPath,
    lastActivityAt: workspace.lastActivityAt,
    isArchived: workspace.isArchived
  }))
  return [...worktrees, ...folders].filter(
    (row) => !row.isArchived && !isWorktreeRetiredByRemoval(row) && isLocal(row.worktreeId)
  )
}

/** The workspace on screen when it is on this computer, else the local one used last. */
export function localChatWorkspace(activeWorktreeId: string | null): RemoteChatWorkspace | null {
  const rows = localRows()
  const pick =
    rows.find((row) => row.worktreeId === activeWorktreeId) ??
    rows.sort((a, b) => b.lastActivityAt - a.lastActivityAt)[0]
  return pick ? { worktreeId: pick.worktreeId, path: pick.path } : null
}

/** Adds `folder` as a folder project on this computer and returns its workspace. */
export async function addFolderChatWorkspace(folder: string): Promise<RemoteChatWorkspace | null> {
  const repo = await useAppStore
    .getState()
    .addRepoPath(folder, 'folder', { runtimeEnvironmentId: null })
  if (!repo) {
    return null
  }
  await useAppStore.getState().fetchWorktrees(repo.id)
  const workspace = localRows().find((row) => row.path === folder)
  return workspace ? { worktreeId: workspace.worktreeId, path: workspace.path } : null
}
