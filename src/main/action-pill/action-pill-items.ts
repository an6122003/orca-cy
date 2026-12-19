// What waits on the person, read from the sources Orca already counts as Needs you: the desktop
// window's Agents-list verdicts, each bot's Needs you items, and this host's access requests.
import {
  AGENT_LIST_STATUS_RANK,
  agentListStatusNeedsYou,
  type AgentListVerdict
} from '../../shared/agent-status/presentation/agent-list-status'
import type { ConnectorAccessRequest } from '../../shared/connector-bot-access-contract'
import type {
  ActionPillBotFace,
  ActionPillDismissKind,
  ActionPillItem,
  ActionPillWho
} from '../../shared/action-pill/action-pill-types'
import type { BotNeedsYouItem } from './action-pill-bot-items'
import type { ActionPillLiveness, ActionPillPaneJudgement } from './action-pill-liveness'

export type ActionPillBot = {
  id: string
  name: string
  folderWorkspaceId: string
  chatSessionId: string | null
  avatar: string | null
  avatarColor?: string | null
  avatarOutfit?: string | null
}

export type ActionPillAccessRequest = { request: ConnectorAccessRequest; person: string }

export type ActionPillSources = {
  verdicts: Readonly<Record<string, AgentListVerdict>> | undefined
  botCounts: Readonly<Record<string, number>>
  bots: readonly ActionPillBot[]
}

export type ActionPillAgentEntry = {
  kind: 'agent'
  id: string
  paneKey: string
  title: string
  since: number
  liveness: Exclude<ActionPillLiveness, 'expired'>
  dismiss: ActionPillDismissKind
  /** Changes whenever the pane's wait does, so a hide lasts only until then. */
  revision: string
}

type NeedsYouVerdict = Extract<AgentListVerdict, { listed: true }>

/** What the pill checks before it counts a pane or bot: whether the wait still stands, and whether
 *  the person hid it on this computer. */
export type ActionPillFilter = {
  judge: (paneKey: string) => ActionPillPaneJudgement
  hidden: (key: string, revision: string) => boolean
}

/** A pane's hide holds until its row changes status or has news. */
export function paneRevision(verdict: Pick<NeedsYouVerdict, 'status' | 'sortAt'>): string {
  return `${verdict.status}:${verdict.sortAt}`
}

/** A bot counted as a whole holds its hide until its count changes. */
export function botGroupRevision(count: number): string {
  return String(count)
}

export type ActionPillEntry =
  | ActionPillAgentEntry
  | { kind: 'bot'; id: string; bot: ActionPillBot; item: BotNeedsYouItem }
  /** A bot whose items could not be read: its count, opened in Orca. */
  | { kind: 'bot-group'; id: string; bot: ActionPillBot; count: number }
  | { kind: 'access'; id: string; bot: ActionPillBot; access: ActionPillAccessRequest }

/** Who and where, read by the controller from the chat host, status rows and the store. */
export type ActionPillDescribe = {
  face(bot: ActionPillBot): ActionPillBotFace
  agent(entry: ActionPillAgentEntry): { who: ActionPillWho; place?: string; host?: string }
}

/** The Needs you panes still waiting and not hidden, the most pressing first. */
function needsYouPanes(
  verdicts: ActionPillSources['verdicts'],
  filter: ActionPillFilter
): ActionPillAgentEntry[] {
  const panes: [ActionPillAgentEntry, NeedsYouVerdict][] = []
  for (const [paneKey, verdict] of Object.entries(verdicts ?? {})) {
    if (!verdict.listed || !agentListStatusNeedsYou(verdict.status)) {
      continue
    }
    const id = `agent:${paneKey}`
    const revision = paneRevision(verdict)
    const { liveness, dismiss } = filter.judge(paneKey)
    if (liveness === 'expired' || filter.hidden(id, revision)) {
      continue
    }
    const entry: ActionPillAgentEntry = {
      kind: 'agent',
      id,
      paneKey,
      title: verdict.title,
      since: verdict.sortAt,
      liveness,
      dismiss,
      revision
    }
    panes.push([entry, verdict])
  }
  return panes
    .sort(
      ([, a], [, b]) =>
        AGENT_LIST_STATUS_RANK[a.status] - AGENT_LIST_STATUS_RANK[b.status] || b.sortAt - a.sortAt
    )
    .map(([entry]) => entry)
}

/** Only bots this host still has: a count for a removed bot opens nothing. */
export function waitingBots(sources: ActionPillSources): [ActionPillBot, number][] {
  return sources.bots.flatMap((bot): [ActionPillBot, number][] => {
    const count = sources.botCounts[bot.id] ?? 0
    return Number.isSafeInteger(count) && count > 0 ? [[bot, count]] : []
  })
}

/** How many things wait, as the collapsed pill says it; the access count is the watch's cached one. */
export function countActionPillItems(
  sources: ActionPillSources,
  accessCount: number,
  filter: ActionPillFilter
): number {
  const bots = waitingBots(sources).reduce(
    (total, [bot, count]) =>
      total + (filter.hidden(`bot:${bot.id}`, botGroupRevision(count)) ? 0 : count),
    0
  )
  return needsYouPanes(sources.verdicts, filter).length + bots + Math.max(0, accessCount)
}

export function listActionPillEntries(
  sources: ActionPillSources,
  accessRequests: readonly ActionPillAccessRequest[],
  botItems: ReadonlyMap<string, readonly BotNeedsYouItem[] | null>,
  filter: ActionPillFilter
): ActionPillEntry[] {
  const agents = needsYouPanes(sources.verdicts, filter)
  const bots = waitingBots(sources).flatMap(([bot, count]): ActionPillEntry[] => {
    const items = botItems.get(bot.id)
    if (items?.length) {
      return items.map((item) => ({ kind: 'bot', id: `bot:${bot.id}:${item.uid}`, bot, item }))
    }
    const id = `bot:${bot.id}`
    return filter.hidden(id, botGroupRevision(count)) ? [] : [{ kind: 'bot-group', id, bot, count }]
  })
  const access = accessRequests.flatMap((entry): ActionPillEntry[] => {
    const bot = sources.bots.find((candidate) => candidate.id === entry.request.botId)
    return bot
      ? [{ kind: 'access', id: `access:${entry.request.requestId}`, bot, access: entry }]
      : []
  })
  return [...agents, ...bots, ...access]
}

/** The list's line: names and faces only, never a workspace, chat or session id. */
export function actionPillItemOf(
  entry: ActionPillEntry,
  describe: ActionPillDescribe
): ActionPillItem {
  switch (entry.kind) {
    case 'agent':
      return {
        id: entry.id,
        kind: 'agent',
        title: entry.title,
        ...describe.agent(entry),
        ...(entry.since > 0 ? { since: entry.since } : {}),
        dismiss: entry.dismiss,
        ...(entry.liveness === 'unverified' ? { expired: true } : {})
      }
    case 'bot':
      return {
        id: entry.id,
        kind: 'bot',
        title: entry.item.title,
        who: { kind: 'bot', bot: describe.face(entry.bot) },
        context: entry.item.label,
        ...(entry.item.chatTitle ? { place: entry.item.chatTitle } : {}),
        since: entry.item.since,
        dismiss: 'cancel-item'
      }
    case 'bot-group':
      return {
        id: entry.id,
        kind: 'bot',
        title: entry.bot.name,
        who: { kind: 'bot', bot: describe.face(entry.bot) },
        count: entry.count,
        dismiss: 'dismiss'
      }
    case 'access':
      return {
        id: entry.id,
        kind: 'access',
        title: entry.access.person,
        who: { kind: 'bot', bot: describe.face(entry.bot) },
        context: entry.bot.name,
        since: entry.access.request.createdAt,
        dismiss: 'decline'
      }
  }
}
