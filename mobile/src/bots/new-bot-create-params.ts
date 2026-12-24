// What the phone's New bot sends: a plain bot, a template's or proposal's, or a copy's.
import type { BotAgent } from '../../../src/shared/bot-types'
import { proposalCreateParams, type BotProposal } from '../../../src/shared/bots/bot-proposal'
import type { BotTemplate } from '../../../src/shared/bots/bot-templates'
import { botTemplateWord } from '../../../src/shared/bots/bot-template-text'
import type { BotCreateParams } from '../../../src/shared/rpc-contract/bots-params'
import type { Translate } from '../i18n/mobile-i18n'
import type { NewBotSeed } from './MobileNewBotPickers'
import { copiedBotParams, type NewBotCopy } from './new-bot-copy'

export function newBotCreateParams(
  form: {
    name: string
    agent: BotAgent
    avatar: string
    /** What it is made from, or the typed purpose. */
    made: BotProposal
    template: BotTemplate | null
    templatePackages: boolean
    seed: NewBotSeed | undefined
    copy: NewBotCopy
  },
  t: Translate
): BotCreateParams {
  const { name, agent, made, template, seed, copy } = form
  if (copy.source) {
    return copiedBotParams(copy.source, { name, agent, avatar: copy.avatar, memory: copy.memory })
  }
  return {
    // A workspace with no note or branch words seeds no purpose: a plain bot, as on the desktop.
    ...(made.purpose.trim()
      ? proposalCreateParams({ ...made, name }, agent, {
          templatePackages: form.templatePackages,
          templateNameShown: template ? botTemplateWord(template, 'name', t) : undefined,
          ...(seed?.fromOffer ? { fromOffer: seed.fromOffer } : {})
        })
      : { name, agent }),
    avatar: form.avatar,
    ...(seed?.takingOver ? { takingOver: true as const } : {})
  }
}
