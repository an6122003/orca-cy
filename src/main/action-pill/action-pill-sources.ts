// Follows the sources the Needs you badges read: the window's Agents-list verdicts, the bots' Needs
// you counts as botsChanged carries them, and the access-request watch's cached list.
import { accessRequestPerson } from '../../shared/bots/bot-access-request'
import type { BotNeedsYouCounts } from '../../shared/bots/bot-change-scope'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { ActionPillAccessRequest, ActionPillSources } from './action-pill-items'

export type ActionPillRuntime = Pick<
  OrcaRuntimeService,
  'readAgentListPublication' | 'onAgentListChanged' | 'onClientEvent' | 'onBotsWritten'
> & {
  readonly bots: Pick<OrcaRuntimeService['bots'], 'enabled' | 'list'>
  readonly botItems: Pick<OrcaRuntimeService['botItems'], 'needsYouCounts'>
  readonly botAccessWatch: Pick<
    NonNullable<OrcaRuntimeService['botAccessWatch']>,
    'list' | 'cachedPendingCount'
  > | null
}

// A count read must not hang the pill on a slow store; a later change reads again.
const MAX_STALE_REREAD_MS = 24 * 60 * 60_000

export class ActionPillSourceWatch {
  private botCounts: Readonly<Record<string, number>> = {}
  private staleTimer: ReturnType<typeof setTimeout> | null = null
  private readGeneration = 0
  private stopped = false

  constructor(
    private readonly runtime: ActionPillRuntime,
    private readonly changed: () => void
  ) {}

  start(): () => void {
    const offList = this.runtime.onAgentListChanged(() => this.changed())
    const offBots = this.runtime.onBotsWritten(() => this.readBotCounts())
    const offEvents = this.runtime.onClientEvent(
      (event) => {
        if (event.type === 'settingsChanged' && event.keys.includes('botsEnabled')) {
          this.readBotCounts()
        } else if (event.type === 'botsChanged') {
          if (event.needsYou) {
            this.applyBotCounts(event.needsYou)
          } else if (!event.kinds || event.kinds.some((kind) => kind === 'items')) {
            this.readBotCounts()
          } else {
            // Access requests and bot renames change the list without changing item counts.
            this.changed()
          }
        }
      },
      { consumesTerminalSideEffects: false }
    )
    this.readBotCounts()
    return () => {
      this.stopped = true
      this.clearStaleTimer()
      offList()
      offBots()
      offEvents()
    }
  }

  private botsEnabled(): boolean {
    return this.runtime.bots.enabled()
  }

  sources(): ActionPillSources {
    const enabled = this.botsEnabled()
    return {
      verdicts: this.runtime.readAgentListPublication()?.verdicts,
      botCounts: enabled ? this.botCounts : {},
      bots: enabled ? this.runtime.bots.list() : []
    }
  }

  accessCount(): number {
    return this.botsEnabled() ? (this.runtime.botAccessWatch?.cachedPendingCount() ?? 0) : 0
  }

  async accessRequests(): Promise<ActionPillAccessRequest[]> {
    const watch = this.runtime.botAccessWatch
    if (!watch || !this.botsEnabled()) {
      return []
    }
    const listed = await watch.list().catch(() => null)
    return listed?.ok
      ? listed.value.map((request) => ({
          requestId: request.requestId,
          botId: request.botId,
          person: accessRequestPerson(request)
        }))
      : []
  }

  private clearStaleTimer(): void {
    if (this.staleTimer) {
      clearTimeout(this.staleTimer)
      this.staleTimer = null
    }
  }

  private applyBotCounts(counts: BotNeedsYouCounts): void {
    this.readGeneration += 1
    this.botCounts = counts.counts
    this.clearStaleTimer()
    // Snoozed items come back on their own; read again when the host says they will.
    const staleIn = counts.staleInMs
    if (typeof staleIn === 'number' && Number.isFinite(staleIn) && staleIn > 0) {
      this.staleTimer = setTimeout(
        () => this.readBotCounts(),
        Math.min(staleIn, MAX_STALE_REREAD_MS)
      )
      this.staleTimer.unref?.()
    }
    this.changed()
  }

  private readBotCounts(): void {
    if (this.stopped) {
      return
    }
    if (!this.botsEnabled()) {
      this.botCounts = {}
      this.changed()
      return
    }
    const generation = ++this.readGeneration
    void this.runtime.botItems
      .needsYouCounts(Date.now())
      .then((counts) => {
        if (counts && !this.stopped && generation === this.readGeneration) {
          this.applyBotCounts(counts)
        }
      })
      .catch(() => {})
  }
}
