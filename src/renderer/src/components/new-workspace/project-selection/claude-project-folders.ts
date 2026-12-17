// Folders Claude works in, from Claude Desktop's local session records, offered as projects in
// the new-workspace picker. Picking one adds it to Orca's projects first.

import type { ClaudeDesktopSessionEntry } from '../../../../../shared/claude-desktop/claude-desktop-session-types'
import type { NewWorkspaceProjectOption } from '@/lib/workspace/creation/new-workspace-project-options'

export const CLAUDE_FOLDER_OPTION_PREFIX = 'claude-folder:'
const CLAUDE_FOLDER_BADGE = '#d97757'
const MAX_FOLDERS = 40

export function isClaudeFolderOptionId(id: string): boolean {
  return id.startsWith(CLAUDE_FOLDER_OPTION_PREFIX)
}

export function claudeFolderFromOptionId(id: string): string | null {
  return isClaudeFolderOptionId(id) ? id.slice(CLAUDE_FOLDER_OPTION_PREFIX.length) : null
}

function isInside(folder: string, root: string): boolean {
  const base = root.replace(/\/+$/, '')
  return folder === base || folder.startsWith(`${base}/`)
}

/** Distinct local folders of Desktop's open sessions, newest activity first, leaving out the
 *  home folder, Orca's bot and scratch folders, and folders an Orca project already holds. */
export function claudeProjectFolders(
  sessions: readonly ClaudeDesktopSessionEntry[],
  projectPaths: readonly string[],
  home: string | null
): string[] {
  const latest = new Map<string, number>()
  for (const session of sessions) {
    const folder = session.folder
    if (!folder || session.archived || session.sshHost || !folder.startsWith('/')) {
      continue
    }
    if (folder === home || /[\\/]\.orca[\\/]|[\\/]orca[\\/]workspaces[\\/]/.test(folder)) {
      continue
    }
    if (projectPaths.some((root) => isInside(folder, root))) {
      continue
    }
    latest.set(folder, Math.max(latest.get(folder) ?? 0, session.lastActivityAt ?? 0))
  }
  return [...latest.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_FOLDERS)
    .map(([folder]) => folder)
}

export function claudeFolderOption(
  folder: string,
  home: string | null,
  detailPrefix: string
): NewWorkspaceProjectOption {
  const shown = home && folder.startsWith(`${home}/`) ? `~${folder.slice(home.length)}` : folder
  return {
    kind: 'project',
    id: `${CLAUDE_FOLDER_OPTION_PREFIX}${folder}`,
    projectId: `${CLAUDE_FOLDER_OPTION_PREFIX}${folder}`,
    displayName: folder.replace(/\/+$/, '').split('/').pop() || folder,
    badgeColor: CLAUDE_FOLDER_BADGE,
    detail: `${detailPrefix} · ${shown}`
  }
}
