// Duplicating a bot from the phone: which bots can be copied, and what bots.create gets for one. The
// computer copies what the phone doesn't show (`cloneFrom`).
import { useState } from 'react'
import { isUploadAvatar } from '../../../src/shared/bot-avatar'
import { isBotAgent, type BotAgent } from '../../../src/shared/bot-types'
import { cloneCreateParams } from '../../../src/shared/bots/bot-clone'
import { freeBotName } from '../../../src/shared/bots/bot-template-view'
import type { BotCreateParams } from '../../../src/shared/rpc-contract/bots-params'
import type { ListedBot } from './host-bots-operations'

export type CopyableBot = ListedBot & { agent: BotAgent }

/** A copy can be made of the owner's own bots, on an agent this phone can name. */
export function isCopyableBot(bot: ListedBot): bot is CopyableBot {
  return bot.agent !== undefined && isBotAgent(bot.agent) && !bot.shareViewer
}

/** `avatar`: another picture the owner shuffled to; null wears the original's. */
export function copiedBotParams(
  source: ListedBot,
  copy: { name: string; agent: BotAgent; avatar: string | null; memory: boolean }
): BotCreateParams {
  const { name, agent, avatar, memory } = copy
  // Its model and permission belong to its agent, so another agent starts on its own defaults.
  const setup = agent === source.agent ? source : null
  const look =
    avatar !== null
      ? { avatar }
      : {
          // An upload is copied by the computer; bots.create takes only a mascot or emoji.
          ...(source.avatar && !isUploadAvatar(source.avatar) ? { avatar: source.avatar } : {}),
          ...(source.avatarColor ? { avatarColor: source.avatarColor } : {}),
          ...(source.avatarOutfit ? { avatarOutfit: source.avatarOutfit } : {})
        }
  return {
    name,
    agent,
    ...(setup?.launch ? { launch: setup.launch } : {}),
    ...(setup?.permissionMode ? { permissionMode: setup.permissionMode } : {}),
    ...look,
    ...cloneCreateParams(source, { memory, picture: avatar === null })
  }
}

export type NewBotCopy = {
  /** The chosen computer's bots that can be copied; none where its Orca can't. */
  bots: readonly CopyableBot[]
  source: CopyableBot | null
  /** A free name for the copy ("Support triage 2"); empty with nothing picked. */
  name: string
  memory: boolean
  /** Another picture picked for the copy; null wears the original's. */
  avatar: string | null
  pick: (bot: CopyableBot | null) => void
  setMemory: (memory: boolean) => void
  setAvatar: (avatar: string) => void
}

/** New bot's "Copy from a bot" among a computer's `bots`; `offered` false where its Orca can't, or while the
 *  form is made from something else. */
export function useNewBotCopy(bots: readonly ListedBot[], offered: boolean): NewBotCopy {
  const [picked, setPicked] = useState<{
    id: string
    memory: boolean
    avatar: string | null
  } | null>(null)
  const copyable = offered ? bots.filter(isCopyableBot) : []
  // Another computer picked in Runs on doesn't have it, so the form is a plain new bot's again there.
  const source = copyable.find((bot) => bot.id === picked?.id) ?? null
  const change = (next: { memory: boolean } | { avatar: string }) =>
    setPicked((current) => current && { ...current, ...next })
  return {
    bots: copyable,
    source,
    name: source
      ? freeBotName(
          source.name,
          bots.map((bot) => bot.name)
        )
      : '',
    memory: source !== null && picked?.memory === true,
    avatar: (source && picked?.avatar) ?? null,
    pick: (bot) => setPicked(bot && { id: bot.id, memory: false, avatar: null }),
    setMemory: (memory) => change({ memory }),
    setAvatar: (avatar) => change({ avatar })
  }
}
