// Duplicate, in a bot row's menu and at the end of its settings; absent where the bot's computer runs an
// Orca that can't copy one.
import { CopyPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ContextMenuItem } from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useBotHostHas } from '@/lib/bot-host-status'
import { BOTS_CLONE_RUNTIME_CAPABILITY } from '../../../../../shared/bot-runtime-capabilities'
import type { Bot } from '../../../../../shared/bot-types'
import { openDuplicateBot } from './duplicate-bot-open'

type DuplicateProps = { bot: Bot; disabled: boolean }

export function BotDuplicateMenuItem({ bot, disabled }: DuplicateProps): React.JSX.Element | null {
  const t = useTranslate()
  return useBotHostHas(bot.hostId, BOTS_CLONE_RUNTIME_CAPABILITY) ? (
    <ContextMenuItem disabled={disabled} onSelect={() => void openDuplicateBot(bot)}>
      <CopyPlus className="size-3.5" />
      {t('bots.row.duplicate', 'Duplicate…')}
    </ContextMenuItem>
  ) : null
}

export function BotDuplicateButton({ bot, disabled }: DuplicateProps): React.JSX.Element | null {
  const t = useTranslate()
  return useBotHostHas(bot.hostId, BOTS_CLONE_RUNTIME_CAPABILITY) ? (
    <Button
      variant="ghost"
      size="sm"
      disabled={disabled}
      onClick={() => void openDuplicateBot(bot)}
    >
      <CopyPlus />
      {t('bots.settingsView.duplicateBot', 'Duplicate bot…')}
    </Button>
  ) : null
}
