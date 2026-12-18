// Runs the pill while its setting is on: counts what waits, shows the pill, and serves the details
// only after the person opens it.
import { chatPaneKeySessionId } from '../../shared/agent-session/view/chat-pane-address'
import { chatPaneKey } from '../../shared/agent-session/view/structured-agent-session-projection'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import type {
  ActionPillAnswer,
  ActionPillDetail,
  ActionPillItem,
  ActionPillState
} from '../../shared/action-pill/action-pill-types'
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
import {
  actionPillItemOf,
  countActionPillItems,
  listActionPillEntries,
  type ActionPillEntry
} from './action-pill-items'
import {
  answerActionPillChatPrompt,
  readActionPillChatDetail,
  type ActionPillChat
} from './action-pill-chat-prompt'
import { ActionPillSourceWatch, type ActionPillRuntime } from './action-pill-sources'
import type { ActionPillWindow } from './action-pill-window'

export type ActionPillControllerRuntime = ActionPillRuntime &
  Pick<OrcaRuntimeService, 'getAgentStatusSnapshotFn' | 'resolveWorkspaceIdentity'>

const STATUS_TEXT_LIMIT = 400

function latestPaneRow(
  rows: readonly AgentStatusIpcPayload[],
  paneKey: string
): AgentStatusIpcPayload | null {
  let latest: AgentStatusIpcPayload | null = null
  for (const row of rows) {
    if (row.paneKey === paneKey && (!latest || row.receivedAt >= latest.receivedAt)) {
      latest = row
    }
  }
  return latest
}

/** What a terminal agent's status says it waits on; only Orca's own view can answer it. */
function statusText(row: AgentStatusIpcPayload | null): string | undefined {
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

export class ActionPillController {
  private stopWatch: (() => void) | null = null
  private entries = new Map<string, ActionPillEntry>()
  private presentQueued = false
  private readonly sources: ActionPillSourceWatch

  constructor(
    private readonly runtime: ActionPillControllerRuntime,
    private readonly window: ActionPillWindow,
    private readonly chat: () => ActionPillChat | null
  ) {
    this.sources = new ActionPillSourceWatch(runtime, () => this.queuePresent())
  }

  start(): void {
    this.stopWatch ??= this.sources.start()
    this.queuePresent()
  }

  stop(): void {
    this.stopWatch?.()
    this.stopWatch = null
    this.entries.clear()
    this.window.dispose()
  }

  state(): ActionPillState {
    return this.window.currentState()
  }

  expand(): void {
    this.window.expand()
  }

  collapse(): void {
    this.entries.clear()
    this.window.collapse()
  }

  dragStart(): void {
    this.window.dragStart()
  }

  dragMove(dx: number, dy: number): void {
    this.window.dragMove(dx, dy)
  }

  dragEnd(): void {
    this.window.dragEnd()
  }

  /** Names what waits; refused unless the person opened the pill. */
  async list(): Promise<ActionPillItem[]> {
    if (!this.window.isExpanded()) {
      return []
    }
    const entries = listActionPillEntries(
      this.sources.sources(),
      await this.sources.accessRequests()
    )
    this.entries = new Map(entries.map((entry) => [entry.id, entry]))
    return entries.map(actionPillItemOf)
  }

  detail(id: string): ActionPillDetail | null {
    const entry = this.window.isExpanded() ? this.entries.get(id) : undefined
    if (!entry) {
      return null
    }
    if (entry.kind !== 'agent') {
      return { kind: 'open-only' }
    }
    const sessionId = chatPaneKeySessionId(entry.paneKey)
    const prompt = sessionId ? readActionPillChatDetail(this.chat(), sessionId) : null
    if (prompt) {
      return prompt
    }
    const rows = this.runtime.getAgentStatusSnapshotFn?.() ?? []
    return { kind: 'open-only', text: statusText(latestPaneRow(rows, entry.paneKey)) }
  }

  async answer(answer: ActionPillAnswer): Promise<boolean> {
    const entry = this.window.isExpanded() ? this.entries.get(answer.id) : undefined
    const sessionId = entry?.kind === 'agent' ? chatPaneKeySessionId(entry.paneKey) : null
    if (!sessionId) {
      return false
    }
    const ok = await answerActionPillChatPrompt(this.chat(), sessionId, answer)
    if (ok) {
      this.collapse()
    }
    return ok
  }

  /** Opens the chat or bot in Orca; the click is the person's, so Orca may come forward. */
  open(id: string): void {
    const entry = this.window.isExpanded() ? this.entries.get(id) : undefined
    this.collapse()
    if (!entry) {
      return
    }
    const route = this.routeOf(entry)
    if (route) {
      openNotificationClickRoute(route.route, route.identity)
    } else {
      revealOrca()
    }
  }

  private routeOf(entry: ActionPillEntry) {
    if (entry.kind !== 'agent') {
      const worktreeId = folderWorkspaceKey(entry.bot.folderWorkspaceId)
      const paneKey = entry.bot.chatSessionId ? chatPaneKey(entry.bot.chatSessionId) : undefined
      const route = resolveChatNoticeClickRoute(worktreeId, paneKey)
      return route ? { route, identity: this.runtime.resolveWorkspaceIdentity(worktreeId) } : null
    }
    const rows = this.runtime.getAgentStatusSnapshotFn?.() ?? []
    const worktreeId = latestPaneRow(rows, entry.paneKey)?.worktreeId
    const isChat = chatPaneKeySessionId(entry.paneKey) !== null
    const route = resolveNotificationClickRoute(worktreeId, entry.paneKey, isChat)
    return route && worktreeId
      ? { route, identity: this.runtime.resolveWorkspaceIdentity(worktreeId) }
      : null
  }

  private queuePresent(): void {
    if (this.presentQueued) {
      return
    }
    this.presentQueued = true
    // Several sources change together; one count per turn of the event loop is enough.
    setTimeout(() => {
      this.presentQueued = false
      if (!this.stopWatch) {
        return
      }
      const count = countActionPillItems(this.sources.sources(), this.sources.accessCount())
      void this.window.present(count)
    }, 0)
  }
}
