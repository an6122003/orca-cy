// New bot's pills: the project it is linked to, and the bot it copies. Under a picked bot, what comes
// with the copy and whether its memory does too.
import { useId, useState } from 'react'
import { Check, CopyPlus, X } from 'lucide-react'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { useTranslate } from '@/i18n/use-translate'
import { composeQuickOpenText } from '../../../../../shared/quick-open/quick-open-path-search'
import type { Bot } from '../../../../../shared/bot-types'
import { BotAvatar } from '../BotAvatar'
import type { NewBotClone, NewBotCloneFields } from './use-new-bot-clone'

function BotPill({
  clone,
  onPick,
  disabled
}: {
  clone: NewBotClone
  onPick: (bot: Bot | null) => void
  disabled: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const { bots, source } = clone
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {source ? (
        <span className="inline-flex h-7 max-w-full items-center gap-1 rounded-full border border-border bg-muted/50 pr-1 pl-1.5 text-xs font-medium text-foreground">
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              className="inline-flex min-w-0 items-center gap-1.5 truncate outline-none hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
            >
              <BotAvatar bot={source} className="size-4 rounded-sm" />
              <span className="truncate">
                {t('bots.clone.copyOf', 'Copy of {{name}}', { name: source.name })}
              </span>
            </button>
          </PopoverTrigger>
          <button
            type="button"
            disabled={disabled}
            aria-label={t('bots.clone.remove', 'Don’t copy a bot')}
            onClick={() => onPick(null)}
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
          >
            <X className="size-3" />
          </button>
        </span>
      ) : (
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            className="inline-flex h-7 items-center gap-1.5 rounded-full border border-dashed border-border px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-solid hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
          >
            <CopyPlus className="size-3.5" />
            <span>{t('bots.clone.pick', 'Copy from a bot')}</span>
          </button>
        </PopoverTrigger>
      )}
      <PopoverContent
        align="start"
        tone="panel"
        scrollable
        className="w-72 max-w-(--radix-popover-content-available-width)"
      >
        <Command>
          <CommandInput variant="picker" placeholder={t('bots.clone.search', 'Search bots…')} />
          <CommandList className="max-h-52">
            <CommandEmpty>{t('bots.clone.noMatch', 'No matching bots')}</CommandEmpty>
            <CommandGroup>
              {bots.map((bot) => (
                <CommandItem
                  key={bot.id}
                  value={`${bot.name} ${bot.id}`}
                  // macOS may store the name as NFD; the composed keyword lets typed accents match.
                  keywords={[composeQuickOpenText(bot.name)]}
                  onSelect={() => {
                    setOpen(false)
                    onPick(bot)
                  }}
                >
                  <BotAvatar bot={bot} className="size-5 rounded-sm" />
                  <span className="flex-1 truncate">{bot.name}</span>
                  {source?.id === bot.id ? (
                    <Check className="size-3.5 shrink-0 text-foreground" />
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

export function NewBotLinks({
  clone,
  fields,
  disabled,
  children
}: {
  clone: NewBotClone
  fields: NewBotCloneFields
  disabled: boolean
  /** The project's pill. */
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const memoryId = useId()
  const { source } = clone
  return (
    <div className="space-y-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {children}
        {clone.bots.length > 0 ? (
          <BotPill clone={clone} onPick={(bot) => clone.pick(bot, fields)} disabled={disabled} />
        ) : null}
      </div>
      {source ? (
        <div className="space-y-2 rounded-md border border-border px-3 py-2.5 text-xs">
          <p className="text-muted-foreground">
            {t(
              'bots.clone.copies',
              'Copies its instructions, skills, tools and settings. Schedules start turned off. Chats, message apps like Slack and who can ask stay with {{name}}.',
              { name: source.name }
            )}
          </p>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={memoryId} className="font-medium text-foreground">
              {t('bots.clone.memory', 'Copy its memory too')}
            </label>
            <Switch
              id={memoryId}
              size="compact"
              checked={clone.memory}
              disabled={disabled}
              onCheckedChange={clone.setMemory}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
