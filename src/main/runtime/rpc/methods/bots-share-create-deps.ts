// What making a bot from a shared link or a built-in template uses of the runtime: its bots, the review
// the owner opened, and the normal automation create for each schedule, turned off.
import { botsRootFolder, localBotHomeFilesystem } from '../../../bots/bot-home'
import type { BotShareCreateDeps } from '../../../bots/sharing/bot-share-create'
import type { OrcaRuntimeService } from '../../orca-runtime'

export function botShareCreateDeps(
  runtime: OrcaRuntimeService,
  remoteOffer = false
): BotShareCreateDeps {
  return {
    bots: runtime.bots,
    filesystem: localBotHomeFilesystem,
    botsRoot: () => botsRootFolder(),
    reviewed: async (reviewId) => (await runtime.botShares()).reviewed(reviewId),
    createPausedSchedule: async (bot, schedule) => {
      await runtime.createAutomation(
        {
          name: schedule.name,
          prompt: schedule.prompt,
          agentId: bot.agent,
          ...(schedule.precheck ? { precheck: schedule.precheck } : {}),
          bot: { runsIn: 'new', resultsTo: 'chat', ...schedule.target, botId: bot.id },
          rrule: schedule.rrule,
          dtstart: Date.now(),
          ...(schedule.timezone ? { timezone: schedule.timezone, timezoneExplicit: true } : {}),
          enabled: false
        },
        undefined,
        undefined,
        remoteOffer ? bot.id : undefined
      )
    }
  }
}
