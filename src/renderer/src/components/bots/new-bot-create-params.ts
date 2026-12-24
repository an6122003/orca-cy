// What New bot's Create sends for a bot of the owner's own, a template's, a proposal's or a copy's.
import { proposalCreateParams, type BotProposal } from '../../../../shared/bots/bot-proposal'
import type { BotTemplate, BotTemplateSkill } from '../../../../shared/bots/bot-templates'
import { botTemplateWord } from '../../../../shared/bots/bot-template-text'
import type { BotCreateParams } from '../../../../shared/rpc-contract/bots-params'
import type { Translate } from '@/i18n/use-translate'
import type { BotAgentSetup } from './BotAgentLaunchPicker'
import type { NewBotPicture } from './use-new-bot-picture'

export function newBotCreateParams(
  form: {
    name: string
    /** What it is made from, as edited; null for a plain bot or a copy. */
    made: BotProposal | null
    /** The proposal's own computer makes it, so the workspaces it named come along. */
    here: boolean
    setup: BotAgentSetup
    picture: Pick<NewBotPicture, 'avatar' | 'avatarColor' | 'avatarOutfit'>
    projectId: string | undefined
    takingOver: true | undefined
    clone: Pick<BotCreateParams, 'cloneFrom'>
    template: BotTemplate | null
    templatePackages: boolean
    keptSkills: ReadonlySet<BotTemplateSkill>
  },
  t: Translate
): BotCreateParams {
  const { made, setup, picture, projectId, takingOver, template } = form
  return {
    ...(made
      ? proposalCreateParams(form.here ? made : { ...made, worktrees: undefined }, setup.agent, {
          templatePackages: form.templatePackages,
          skills: [...form.keptSkills],
          templateNameShown: template ? botTemplateWord(template, 'name', t) : undefined
        })
      : { name: form.name }),
    ...setup,
    launch: setup.launch,
    avatar: picture.avatar,
    avatarColor: picture.avatarColor,
    avatarOutfit: picture.avatarOutfit,
    ...(projectId ? { projectId } : {}),
    ...(takingOver ? { takingOver } : {}),
    ...form.clone
  }
}
