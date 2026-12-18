// What waits on the person, read from the sources Orca already counts as Needs you: the desktop
// window's Agents-list verdicts, each bot's Needs you items, and this host's access requests.
import {
  AGENT_LIST_STATUS_RANK,
  agentListStatusNeedsYou,
  type AgentListVerdict
} from '../../shared/agent-status/presentation/agent-list-status'
import type { ActionPillItem } from '../../shared/action-pill/action-pill-types'

export type ActionPillBot = {
  id: string
  name: string
  folderWorkspaceId: string
  chatSessionId: string | null
}

export type ActionPillAccessRequest = { requestId: string; botId: string; person: string }

export type ActionPillSources = {
  verdicts: Readonly<Record<string, AgentListVerdict>> | undefined
  botCounts: Readonly<Record<string, number>>
  bots: readonly ActionPillBot[]
}

export type ActionPillEntry =
  | { kind: 'agent'; id: string; paneKey: string; title: string }
  | { kind: 'bot'; id: string; bot: ActionPillBot; count: number }
  | { kind: 'access'; id: string; bot: ActionPillBot; person: string; requestId: string }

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
function waitingBots(sources: ActionPillSources): [ActionPillBot, number][] {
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
  accessRequests: readonly ActionPillAccessRequest[]
): ActionPillEntry[] {
  const agents = needsYouPanes(sources.verdicts).map(([paneKey, verdict]): ActionPillEntry => ({
    kind: 'agent',
    id: `agent:${paneKey}`,
    paneKey,
    title: verdict.title
  }))
  const bots = waitingBots(sources).map(([bot, count]): ActionPillEntry => ({
    kind: 'bot',
    id: `bot:${bot.id}`,
    bot,
    count
  }))
  const access = accessRequests.flatMap((request): ActionPillEntry[] => {
    const bot = sources.bots.find((candidate) => candidate.id === request.botId)
    return bot
      ? [
          {
            kind: 'access',
            id: `access:${request.requestId}`,
            bot,
            person: request.person,
            requestId: request.requestId
          }
        ]
      : []
  })
  return [...agents, ...bots, ...access]
}

export function actionPillItemOf(entry: ActionPillEntry): ActionPillItem {
  switch (entry.kind) {
    case 'agent':
      return { id: entry.id, kind: 'agent', title: entry.title }
    case 'bot':
      return { id: entry.id, kind: 'bot', botName: entry.bot.name, count: entry.count }
    case 'access':
      return { id: entry.id, kind: 'access', botName: entry.bot.name, person: entry.person }
  }
}
