// Who is asking and where, for the pill's list: the agent's kind, the project and workspace names,
// the computer it runs on, and a bot's face with its uploaded picture.
import { chatPaneKeySessionId } from '../../shared/agent-session/view/chat-pane-address'
import { parseBotAvatar } from '../../shared/bot-avatar'
import { parseExecutionHostId } from '../../shared/execution-host/execution-host'
import type { AgentStatusIpcPayload } from '../../shared/agent-status/contracts/agent-status-ipc-payload'
import type { ActionPillBotFace } from '../../shared/action-pill/action-pill-types'
import type { RuntimeStore } from '../runtime/construction/runtime-store-contract'
import { readTerminalAgentWorkspaceLabels } from '../runtime/push/notifications/terminal-agent-workspace-labels'
import type { ActionPillAgentEntry, ActionPillBot, ActionPillDescribe } from './action-pill-items'
import type { ActionPillChat } from './action-pill-chat-prompt'

// A picture bigger than this is not worth the IPC; the tile falls back to the bot's initial.
const MAX_PICTURE_BYTES = 1024 * 1024

export type ActionPillHostNames = {
  sshTargets: readonly { id: string; label: string }[]
  environments: readonly { id: string; name: string }[]
  /** Names the person gave hosts in Orca's settings. */
  overrides?: ReadonlyMap<string, string>
}

export function latestPaneRow(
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

/** The computer's name as Orca's host lists show it; none for this computer. */
export function actionPillHostName(hostId: string, names: ActionPillHostNames): string | undefined {
  const parsed = parseExecutionHostId(hostId)
  if (!parsed || parsed.kind === 'local') {
    return undefined
  }
  const named = names.overrides?.get(parsed.id)
  if (named) {
    return named
  }
  if (parsed.kind === 'ssh') {
    return (
      names.sshTargets.find((target) => target.id === parsed.targetId)?.label || parsed.targetId
    )
  }
  return names.environments.find((entry) => entry.id === parsed.environmentId)?.name
}

type AgentSources = {
  chat: ActionPillChat | null
  rows: readonly AgentStatusIpcPayload[]
  store: RuntimeStore | null
  hosts: ActionPillHostNames
}

function describeAgent(
  entry: ActionPillAgentEntry,
  sources: AgentSources
): ReturnType<ActionPillDescribe['agent']> {
  const sessionId = chatPaneKeySessionId(entry.paneKey)
  const conversation = sessionId ? sources.chat?.deps.store.getConversation(sessionId) : null
  const row = latestPaneRow(sources.rows, entry.paneKey)
  const workspaceId = conversation?.location?.workspaceId ?? row?.worktreeId
  const hostId =
    conversation?.location?.executionHostId ??
    (workspaceId ? sources.store?.getWorktreeMeta(workspaceId)?.hostId : undefined)
  const labels = workspaceId
    ? readTerminalAgentWorkspaceLabels(sources.store, undefined, workspaceId, '')
    : null
  const place = [...new Set([labels?.repoLabel, labels?.worktreeLabel].filter(Boolean))].join(' · ')
  const host = hostId ? actionPillHostName(hostId, sources.hosts) : undefined
  return {
    who: { kind: 'agent', agentType: conversation?.provider || row?.agentType || null },
    ...(place ? { place } : {}),
    ...(host ? { host } : {})
  }
}

/** Uploaded bot pictures as data URLs, read once per picture version. */
export class ActionPillBotPictures {
  private readonly pictures = new Map<string, string | null>()

  constructor(private readonly read: (botId: string) => Promise<Buffer | null>) {}

  private keyOf(bot: ActionPillBot): string | null {
    const parsed = parseBotAvatar(bot.avatar)
    return parsed?.kind === 'upload' ? `${bot.id}|${parsed.version}` : null
  }

  async load(bots: readonly ActionPillBot[]): Promise<void> {
    await Promise.all(
      bots.map(async (bot) => {
        const key = this.keyOf(bot)
        if (!key || this.pictures.has(key)) {
          return
        }
        const png = await this.read(bot.id).catch(() => null)
        this.pictures.set(
          key,
          png && png.byteLength <= MAX_PICTURE_BYTES
            ? `data:image/png;base64,${png.toString('base64')}`
            : null
        )
      })
    )
  }

  face(bot: ActionPillBot): ActionPillBotFace {
    const key = this.keyOf(bot)
    return {
      name: bot.name,
      avatar: bot.avatar,
      avatarColor: bot.avatarColor ?? null,
      avatarOutfit: bot.avatarOutfit ?? null,
      picture: key ? (this.pictures.get(key) ?? null) : null
    }
  }
}

export function actionPillDescribe(
  pictures: ActionPillBotPictures,
  sources: AgentSources
): ActionPillDescribe {
  return {
    face: (bot) => pictures.face(bot),
    agent: (entry) => describeAgent(entry, sources)
  }
}
