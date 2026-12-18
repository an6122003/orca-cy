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
  ActionPillItem,
  ActionPillWho
} from '../../shared/action-pill/action-pill-types'
import type { BotNeedsYouItem } from './action-pill-bot-items'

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

type NeedsYouVerdict = Extract<AgentListVerdict, { listed: true }>

function needsYouPanes(
  verdicts: ActionPillSources['verdicts']
): [paneKey: string, verdict: NeedsYouVerdict][] {
  const panes: [string, NeedsYouVerdict][] = []
  for (const [paneKey, verdict] of Object.entries(verdicts ?? {})) {
    if (verdict.listed && agentListStatusNeedsYou(verdict.status)) {
      panes.push([paneKey, verdict])
    }
  }
  return panes.sort(
    ([, a], [, b]) =>
      AGENT_LIST_STATUS_RANK[a.status] - AGENT_LIST_STATUS_RANK[b.status] || b.sortAt - a.sortAt
  )
}

/** Only bots this host still has: a count for a removed bot opens nothing. */
export function waitingBots(sources: ActionPillSources): [ActionPillBot, number][] {
  return sources.bots.flatMap((bot): [ActionPillBot, number][] => {
    const count = sources.botCounts[bot.id] ?? 0
    return Number.isSafeInteger(count) && count > 0 ? [[bot, count]] : []
  })
}

/** How many things wait, as the collapsed pill says it; the access count is the watch's cached one. */
export function countActionPillItems(sources: ActionPillSources, accessCount: number): number {
  const bots = waitingBots(sources).reduce((total, [, count]) => total + count, 0)
  return needsYouPanes(sources.verdicts).length + bots + Math.max(0, accessCount)
}

export function listActionPillEntries(
  sources: ActionPillSources,
  accessRequests: readonly ActionPillAccessRequest[],
  botItems: ReadonlyMap<string, readonly BotNeedsYouItem[] | null>
): ActionPillEntry[] {
  const agents = needsYouPanes(sources.verdicts).map(([paneKey, verdict]): ActionPillEntry => ({
    kind: 'agent',
    id: `agent:${paneKey}`,
    paneKey,
    title: verdict.title,
    since: verdict.sortAt
  }))
  const bots = waitingBots(sources).flatMap(([bot, count]): ActionPillEntry[] => {
    const items = botItems.get(bot.id)
    return items?.length
      ? items.map((item) => ({ kind: 'bot', id: `bot:${bot.id}:${item.uid}`, bot, item }))
      : [{ kind: 'bot-group', id: `bot:${bot.id}`, bot, count }]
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
        ...(entry.since > 0 ? { since: entry.since } : {})
      }
    case 'bot':
      return {
        id: entry.id,
        kind: 'bot',
        title: entry.item.title,
        who: { kind: 'bot', bot: describe.face(entry.bot) },
        context: entry.item.label,
        ...(entry.item.chatTitle ? { place: entry.item.chatTitle } : {}),
        since: entry.item.since
      }
    case 'bot-group':
      return {
        id: entry.id,
        kind: 'bot',
        title: entry.bot.name,
        who: { kind: 'bot', bot: describe.face(entry.bot) },
        count: entry.count
      }
    case 'access':
      return {
        id: entry.id,
        kind: 'access',
        title: entry.access.person,
        who: { kind: 'bot', bot: describe.face(entry.bot) },
        context: entry.bot.name,
        since: entry.access.request.createdAt
      }
  }
}
