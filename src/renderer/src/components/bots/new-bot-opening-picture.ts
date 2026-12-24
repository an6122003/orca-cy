// The picture New bot opens on: a shared bot's, a proposal's mascot, or the original's for a copy; none
// means a random mascot.
import { parseBotAvatar } from '../../../../shared/bot-avatar'
import type { NewBotCloneOf } from './clone/use-new-bot-clone'
import type { NewBotDialogProps } from './new-bot-dialog-types'
import { sharedLook, sharedMascot, sharedPicturePng } from './sharing/new-bot-from-share'
import type { NewBotOpeningPicture } from './use-new-bot-picture'

function clonedPicture({ bot, picture }: NewBotCloneOf): NewBotOpeningPicture {
  const avatar = parseBotAvatar(bot.avatar)
  return avatar?.kind === 'mascot'
    ? {
        mascot: avatar.id,
        look: { color: bot.avatarColor ?? undefined, outfit: bot.avatarOutfit ?? undefined }
      }
    : { upload: picture }
}

export function newBotOpeningPicture({
  fromShare,
  proposal,
  cloneOf
}: Pick<NewBotDialogProps, 'fromShare' | 'proposal' | 'cloneOf'>): NewBotOpeningPicture {
  if (fromShare) {
    const { review } = fromShare
    return {
      mascot: sharedMascot(review),
      upload: sharedPicturePng(review),
      look: sharedLook(review)
    }
  }
  return cloneOf ? clonedPicture(cloneOf) : { mascot: proposal?.mascot }
}
