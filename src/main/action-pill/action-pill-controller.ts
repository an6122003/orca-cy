// Runs the pill while its setting is on: counts what waits, shows the pill, and serves the details
// only after the person opens it. Answers go through the same calls Orca's own cards make.
import { chatPaneKeySessionId } from '../../shared/agent-session/view/chat-pane-address'
import { grantAccessRequest } from '../../shared/bots/bot-access-request'
import type {
  ActionPillAnswer,
  ActionPillDetail,
  ActionPillItem,
  ActionPillShape,
  ActionPillState
} from '../../shared/action-pill/action-pill-types'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { RuntimeStore } from '../runtime/construction/runtime-store-contract'
import {
  actionPillItemOf,
  countActionPillItems,
  listActionPillEntries,
  waitingBots,
  type ActionPillBot,
  type ActionPillEntry
} from './action-pill-items'
import {
  answerActionPillChatPrompt,
  readActionPillChatPrompt,
  type ActionPillChat
} from './action-pill-chat-prompt'
import {
  answerBotItem,
  listBotNeedsYouItems,
  readBotItemDetail,
  type BotNeedsYouItem
} from './action-pill-bot-items'
import { accessPrompt, answerAccessRequest, type AccessGrantKind } from './action-pill-access'
import {
  ActionPillBotPictures,
  actionPillDescribe,
  type ActionPillHostNames
} from './action-pill-describe'
import { openActionPillEntryInOrca, paneStatusText } from './action-pill-routes'
import type { ActionPillRpc } from './action-pill-rpc'
import { ActionPillSourceWatch, type ActionPillRuntime } from './action-pill-sources'
import type { ActionPillWindow } from './action-pill-window'

export type ActionPillControllerRuntime = ActionPillRuntime &
  Pick<OrcaRuntimeService, 'getAgentStatusSnapshotFn' | 'resolveWorkspaceIdentity' | 'requireStore'>

export type ActionPillControllerDeps = {
  chat: () => ActionPillChat | null
  rpc: ActionPillRpc
  hostNames: () => Promise<ActionPillHostNames>
}

const NO_HOST_NAMES: ActionPillHostNames = { sshTargets: [], environments: [] }

type AccessEntry = Extract<ActionPillEntry, { kind: 'access' }>

export class ActionPillController {
  private stopWatch: (() => void) | null = null
  private entries = new Map<string, ActionPillEntry>()
  private presentQueued = false
  private readonly sources: ActionPillSourceWatch
  private readonly pictures: ActionPillBotPictures

  constructor(
    private readonly runtime: ActionPillControllerRuntime,
    private readonly window: ActionPillWindow,
    private readonly deps: ActionPillControllerDeps
  ) {
    this.sources = new ActionPillSourceWatch(runtime, () => this.queuePresent())
    this.pictures = new ActionPillBotPictures((botId) => runtime.bots.readAvatarImage(botId))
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

  setShape(shape: ActionPillShape | null): void {
    this.window.setShape(shape)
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
    const sources = this.sources.sources()
    const bots = waitingBots(sources).map(([bot]) => bot)
    const [access, botItems, hosts] = await Promise.all([
      this.sources.accessRequests(),
      this.readBotItems(bots),
      this.deps.hostNames().catch(() => NO_HOST_NAMES),
      this.pictures.load(sources.bots)
    ])
    const entries = listActionPillEntries(sources, access, botItems)
    this.entries = new Map(entries.map((entry) => [entry.id, entry]))
    const describe = actionPillDescribe(this.pictures, {
      chat: this.deps.chat(),
      rows: this.rows(),
      store: this.store(),
      hosts
    })
    return entries.map((entry) => actionPillItemOf(entry, describe))
  }

  async detail(id: string): Promise<ActionPillDetail | null> {
    const entry = this.entry(id)
    switch (entry?.kind) {
      case undefined:
        return null
      case 'agent': {
        const sessionId = chatPaneKeySessionId(entry.paneKey)
        const prompt = sessionId
          ? await readActionPillChatPrompt(this.deps.chat(), sessionId)
          : null
        return prompt
          ? { kind: 'prompt', prompt }
          : { kind: 'open-only', text: paneStatusText(this.rows(), entry.paneKey) }
      }
      case 'bot':
        return readBotItemDetail(this.runtime.botItems, entry.bot.id, entry.item.uid)
      case 'bot-group':
        return { kind: 'open-only' }
      case 'access': {
        const grant = this.grantOf(entry)
        return grant
          ? { kind: 'prompt', prompt: accessPrompt(entry.bot.name, entry.access.request, grant) }
          : { kind: 'open-only' }
      }
    }
  }

  /** Answers in place; the page shows it sent, then moves on or closes. */
  async answer(answer: ActionPillAnswer): Promise<boolean> {
    const entry = this.entry(answer.id)
    switch (entry?.kind) {
      case undefined:
      case 'bot-group':
        return false
      case 'agent': {
        const sessionId = chatPaneKeySessionId(entry.paneKey)
        return sessionId ? answerActionPillChatPrompt(this.deps.chat(), sessionId, answer) : false
      }
      case 'bot':
        return answerBotItem(
          this.runtime.botItems,
          this.deps.rpc,
          entry.bot.id,
          entry.item.uid,
          answer
        )
      case 'access': {
        const grant = this.grantOf(entry)
        return grant
          ? answerAccessRequest(this.deps.rpc, entry.access.request, grant, answer)
          : false
      }
    }
  }

  open(id: string): void {
    const entry = this.entry(id)
    this.collapse()
    openActionPillEntryInOrca(this.runtime, this.rows(), entry)
  }

  private entry(id: string): ActionPillEntry | undefined {
    return this.window.isExpanded() ? this.entries.get(id) : undefined
  }

  private rows() {
    return this.runtime.getAgentStatusSnapshotFn?.() ?? []
  }

  private store(): RuntimeStore | null {
    try {
      return this.runtime.requireStore()
    } catch {
      return null
    }
  }

  /** How a grant changes the bot's people, from the bot as it stands now. */
  private grantOf(entry: AccessEntry): AccessGrantKind | null {
    const bot = this.runtime.bots.list().find((candidate) => candidate.id === entry.bot.id)
    return bot ? grantAccessRequest(bot, entry.access.request).kind : null
  }

  private async readBotItems(
    bots: readonly ActionPillBot[]
  ): Promise<Map<string, BotNeedsYouItem[] | null>> {
    const now = Date.now()
    const read = await Promise.all(
      bots.map(async (bot): Promise<[string, BotNeedsYouItem[] | null]> => [
        bot.id,
        await listBotNeedsYouItems(this.runtime.botItems, bot.id, now)
      ])
    )
    return new Map(read)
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
