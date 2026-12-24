import { useHostBots } from '@/lib/bot-catalog'
import { NewBotDialog } from '../NewBotDialog'
import { freeBotName } from '../sharing/new-bot-from-share'
import { closeDuplicateBot, type DuplicateBotRequest } from './duplicate-bot-open'

/** New bot, filled in from one bot, on that bot's computer. */
export function DuplicateBotDialog({
  request
}: {
  request: DuplicateBotRequest
}): React.JSX.Element {
  const { bot, picture } = request
  const bots = useHostBots(bot.hostId)
  return (
    <NewBotDialog
      open
      onOpenChange={(open) => !open && closeDuplicateBot()}
      initialName={freeBotName(bot.name, bots)}
      initialSetup={{ agent: bot.agent, launch: bot.launch }}
      initialProjectId={bot.projectId}
      hosts={[bot.hostId]}
      cloneOf={{ bot, picture }}
    />
  )
}
