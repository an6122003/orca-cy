import React from 'react'
import { Bot as BotIcon, Check, ExternalLink, MonitorUp } from 'lucide-react'
import { BotAvatar } from '../../bots/BotAvatar'
import type { Bot } from '../../../../../shared/bot-types'
import { useTranslate } from '@/i18n/use-translate'
import {
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from '@/components/ui/context-menu'
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'

type DesktopProfile = { id: string; label: string }

/** The app a session was made in, and opening it there. */
export type SidebarSessionOriginal = {
  /** "Claude Second", "Codex", "Antigravity"… */
  appName: string
  /** Claude Desktop profiles have their own Open items below. */
  kind: 'claude-desktop' | 'app'
  open: () => void
}

export type SidebarSessionLinkActions = {
  original: SidebarSessionOriginal | null
  /** Null for sessions Claude Desktop cannot open (only Claude Code sessions). */
  claudeDesktop: {
    /** The Desktop profiles that list it already. */
    inProfiles: readonly DesktopProfile[]
    profiles: readonly DesktopProfile[]
    open: (profileId: string) => void
  } | null
  bots: { id: string; name: string; bot: Bot; attached: boolean; toggle: () => void }[]
}

/** Claude Desktop and bot hand-offs, below Session History's own actions. */
export function SidebarSessionLinkMenuItems({
  menuKind,
  links
}: {
  menuKind: 'dropdown' | 'context'
  links: SidebarSessionLinkActions
}): React.JSX.Element | null {
  const t = useTranslate()
  const Item = menuKind === 'context' ? ContextMenuItem : DropdownMenuItem
  const Separator = menuKind === 'context' ? ContextMenuSeparator : DropdownMenuSeparator
  const Sub = menuKind === 'context' ? ContextMenuSub : DropdownMenuSub
  const SubTrigger = menuKind === 'context' ? ContextMenuSubTrigger : DropdownMenuSubTrigger
  const SubContent = menuKind === 'context' ? ContextMenuSubContent : DropdownMenuSubContent
  const desktop = links.claudeDesktop
  const renderAddItem = (profile: DesktopProfile): React.JSX.Element => (
    <Item key={profile.id} onSelect={() => desktop?.open(profile.id)}>
      {profile.label}
    </Item>
  )
  const original = links.original?.kind === 'app' ? links.original : null
  if (!desktop && !original && links.bots.length === 0) {
    return null
  }
  // Profiles that do not list it yet; with one profile this is "Add to Claude Desktop".
  const addTo = desktop
    ? desktop.profiles.filter(
        (profile) => !desktop.inProfiles.some((listed) => listed.id === profile.id)
      )
    : []
  return (
    <>
      <Separator />
      {original ? (
        <Item onSelect={original.open}>
          <ExternalLink className="size-3.5" />
          {t('sidebar.sessions.openInApp', 'Open in {{name}}', { name: original.appName })}
        </Item>
      ) : null}
      {desktop?.inProfiles.map((profile) => (
        <Item key={`open-${profile.id}`} onSelect={() => desktop.open(profile.id)}>
          <MonitorUp className="size-3.5" />
          {t('sidebar.sessions.openInProfile', 'Open in {{name}}', { name: profile.label })}
        </Item>
      ))}
      {desktop && addTo.length === 1 && addTo[0] ? (
        <Item onSelect={() => desktop.open(addTo[0]?.id ?? '')}>
          <MonitorUp className="size-3.5" />
          {t('sidebar.sessions.addToProfile', 'Add to {{name}}', { name: addTo[0].label })}
        </Item>
      ) : null}
      {desktop && addTo.length > 1 ? (
        <Sub>
          <SubTrigger>
            <MonitorUp className="size-3.5" />
            {t('sidebar.sessions.addToClaudeDesktop', 'Add to Claude Desktop')}
          </SubTrigger>
          <SubContent>{addTo.map((profile) => renderAddItem(profile))}</SubContent>
        </Sub>
      ) : null}
      {links.bots.length > 0 ? (
        <Sub>
          <SubTrigger>
            <BotIcon className="size-3.5" />
            {t('sidebar.sessions.giveToBot', 'Give to bot')}
          </SubTrigger>
          <SubContent>
            {links.bots.map((bot) => (
              <Item
                key={bot.id}
                onSelect={(event) => {
                  event.preventDefault()
                  bot.toggle()
                }}
              >
                <Check className={bot.attached ? 'size-3.5' : 'invisible size-3.5'} />
                <BotAvatar bot={bot.bot} className="size-5 rounded-[5px] text-[9px]" />
                {bot.name}
              </Item>
            ))}
          </SubContent>
        </Sub>
      ) : null}
    </>
  )
}
