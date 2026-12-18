// Where "Open in Orca" goes for each waiting thing, and what a terminal agent's status says it waits
// on when only Orca's own view can answer it.
import { chatPaneKeySessionId } from '../../shared/agent-session/view/chat-pane-address'
import { chatPaneKey } from '../../shared/agent-session/view/structured-agent-session-projection'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import type { AgentStatusIpcPayload } from '../../shared/agent-status/contracts/agent-status-ipc-payload'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import {
  openNotificationClickRoute,
  resolveChatNoticeClickRoute,
  resolveNotificationClickRoute
} from '../ipc/notifications/notification-click-route'
import { mainWindow } from '../window/app-window-registry'
import { safelyRevealWindow } from '../window/activation/focus-existing-window'
import { openMainWindowIfAvailable } from '../window/ownership/workspace-selection'
import type { ActionPillEntry } from './action-pill-items'
import { latestPaneRow } from './action-pill-describe'

const STATUS_TEXT_LIMIT = 400

/** What a terminal agent's status says it waits on. */
export function paneStatusText(
  rows: readonly AgentStatusIpcPayload[],
  paneKey: string
): string | undefined {
  const row = latestPaneRow(rows, paneKey)
  const text = [row?.toolName, row?.toolInput].filter(Boolean).join(': ').replace(/\s+/g, ' ')
  return text ? text.slice(0, STATUS_TEXT_LIMIT) : undefined
}

function revealOrca(): void {
  const main = mainWindow()
  if (main) {
    safelyRevealWindow(main)
  } else {
    void openMainWindowIfAvailable()
  }
}

function routeOf(
  runtime: Pick<OrcaRuntimeService, 'resolveWorkspaceIdentity'>,
  rows: readonly AgentStatusIpcPayload[],
  entry: ActionPillEntry
) {
  if (entry.kind !== 'agent') {
    const worktreeId = folderWorkspaceKey(entry.bot.folderWorkspaceId)
    const paneKey = entry.bot.chatSessionId ? chatPaneKey(entry.bot.chatSessionId) : undefined
    const route = resolveChatNoticeClickRoute(worktreeId, paneKey)
    return route ? { route, identity: runtime.resolveWorkspaceIdentity(worktreeId) } : null
  }
  const worktreeId = latestPaneRow(rows, entry.paneKey)?.worktreeId
  const isChat = chatPaneKeySessionId(entry.paneKey) !== null
  const route = resolveNotificationClickRoute(worktreeId, entry.paneKey, isChat)
  return route && worktreeId
    ? { route, identity: runtime.resolveWorkspaceIdentity(worktreeId) }
    : null
}

/** Opens the chat or bot in Orca; the click is the person's, so Orca may come forward. */
export function openActionPillEntryInOrca(
  runtime: Pick<OrcaRuntimeService, 'resolveWorkspaceIdentity'>,
  rows: readonly AgentStatusIpcPayload[],
  entry: ActionPillEntry | undefined
): void {
  const route = entry ? routeOf(runtime, rows, entry) : null
  if (route) {
    openNotificationClickRoute(route.route, route.identity)
  } else {
    revealOrca()
  }
}
