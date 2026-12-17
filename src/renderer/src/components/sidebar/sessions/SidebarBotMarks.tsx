import React from 'react'
import { useBots } from '@/lib/bot-catalog'
import { BotAvatar } from '../../bots/BotAvatar'
import type { Bot } from '../../../../../shared/bot-types'

const MAX_SHOWN = 3

/** Small avatars of the bots that work on a project or session. */
export function SidebarBotMarks({
  bots,
  title
}: {
  bots: readonly Bot[]
  title: (names: string) => string
}): React.JSX.Element | null {
  if (bots.length === 0) {
    return null
  }
  const names = bots.map((bot) => bot.name).join(', ')
  return (
    <span
      className="flex shrink-0 items-center -space-x-1"
      title={title(names)}
      aria-label={title(names)}
      data-sidebar-bot-marks=""
    >
      {bots.slice(0, MAX_SHOWN).map((bot) => (
        <BotAvatar
          key={bot.id}
          bot={bot}
          className="size-4 rounded-[4px] text-[8px] ring-1 ring-sidebar"
        />
      ))}
      {bots.length > MAX_SHOWN ? (
        <span className="pl-1.5 text-[11px] text-muted-foreground">+{bots.length - MAX_SHOWN}</span>
      ) : null}
    </span>
  )
}

/** The bots a session was given to (its menu's Give to bot ticks), as marks. */
export function SidebarSessionBotMarks({
  attachedIds,
  title
}: {
  attachedIds: readonly string[]
  title: (names: string) => string
}): React.JSX.Element | null {
  const bots = useBots()
  if (attachedIds.length === 0) {
    return null
  }
  return <SidebarBotMarks bots={bots.filter((bot) => attachedIds.includes(bot.id))} title={title} />
}
