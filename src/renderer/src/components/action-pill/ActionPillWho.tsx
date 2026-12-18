import { UserPlus } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { useNow } from '@/lib/window-activity/use-now'
import { recomputeOn } from '@/lib/recompute-on'
import { sessionAgeLabel } from '@/components/sidebar/sessions/sidebar-session-age'
import { BotAvatarTile } from '@/components/bots/BotAvatar'
import { useBotMascotLayers } from '@/components/bots/bot-mascot-look'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { parseBotAvatar } from '../../../../shared/bot-avatar'
import { botFallback } from '../../../../shared/bots/bot-avatar-fallback'
import { wornBotOutfit } from '../../../../shared/bots/bot-avatar-outfit'
import { BOT_ACCESS_COPY } from '../../../../shared/bots/bot-access-copy'
import { formatAgentTypeLabel } from '../../../../shared/agent-status/presentation/agent-type-label'
import type {
  ActionPillBotFace,
  ActionPillItem
} from '../../../../shared/action-pill/action-pill-types'

/** The bot's mascot or uploaded picture as Orca's bot list draws it, else its emoji or initial. */
function BotFace({ bot, large }: { bot: ActionPillBotFace; large: boolean }): React.JSX.Element {
  const parsed = parseBotAvatar(bot.avatar)
  const mascot = useBotMascotLayers(
    parsed?.kind === 'mascot' ? parsed.id : null,
    bot.avatarColor,
    wornBotOutfit(bot.avatarOutfit)
  )
  return (
    <BotAvatarTile
      src={mascot?.src ?? bot.picture}
      outfit={mascot?.outfit}
      fallback={botFallback(bot)}
      className={cn(large ? 'size-8 rounded-lg text-sm' : 'size-7 rounded-md')}
    />
  )
}

/** Who asks: the bot's face, or the agent's mark; an access request wears a small person badge. */
export function WhoFace({
  item,
  large = false
}: {
  item: ActionPillItem
  large?: boolean
}): React.JSX.Element {
  if (item.who.kind === 'agent') {
    return (
      <span
        aria-hidden
        className={cn(
          'flex shrink-0 items-center justify-center bg-foreground/6',
          large ? 'size-8 rounded-lg' : 'size-7 rounded-md'
        )}
      >
        <AgentTypeIcon agentType={item.who.agentType} size={large ? 18 : 16} />
      </span>
    )
  }
  return (
    <span aria-hidden className="relative shrink-0">
      <BotFace bot={item.who.bot} large={large} />
      {item.kind === 'access' ? (
        <span className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-(--notice-surface) text-muted-foreground ring-1 ring-(--notice-border)">
          <UserPlus className="size-2.5" />
        </span>
      ) : null}
    </span>
  )
}

export function itemTitle(t: Translate, item: ActionPillItem): string {
  if (item.count !== undefined) {
    return t('actionPill.item.bot', '{{name}} needs you ({{count}})', {
      name: item.title,
      count: item.count
    })
  }
  if (item.title) {
    return item.title
  }
  return item.kind === 'agent'
    ? t('actionPill.item.untitled', 'Untitled chat')
    : t('actionPill.item.untitledItem', 'Untitled item')
}

/** Who is asking and where: the agent or bot, the item's number, the project, chat and computer. */
export function whoParts(t: Translate, item: ActionPillItem): string[] {
  const asker =
    item.who.kind === 'agent'
      ? formatAgentTypeLabel(item.who.agentType, t('actionPill.agent', 'Agent'))
      : item.who.bot.name
  const parts =
    item.kind === 'access'
      ? [t('bots.accessRequest.heading', BOT_ACCESS_COPY.heading), item.context]
      : [item.count === undefined ? asker : undefined, item.context, item.place, item.host]
  return parts.filter((part): part is string => Boolean(part))
}

/** How long it has waited, aging on the shared minute tick: "now", "5m", "3h", "2d". */
export function WaitTime({ since }: { since: number | undefined }): React.JSX.Element | null {
  const t = useTranslate()
  const now = useNow(60_000)
  if (!since) {
    return null
  }
  return (
    <time
      dateTime={new Date(since).toISOString()}
      className="shrink-0 text-[11px] text-muted-foreground tabular-nums"
    >
      {recomputeOn([now], () => sessionAgeLabel(since, now, t))}
    </time>
  )
}
