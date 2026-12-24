// New bot's "Copy from a bot": the bot it copies, and the fields picking one fills in. What New bot
// doesn't show (skills, tools, schedules, settings) the host copies at Create.
import { useRef, useState } from 'react'
import { readBotAvatarPng } from '@/lib/bot-avatar-rpc'
import { useBotHostHas } from '@/lib/bot-host-status'
import {
  PICKABLE_BOT_MASCOT_IDS,
  isUploadAvatar,
  parseBotAvatar
} from '../../../../../shared/bot-avatar'
import { BOTS_CLONE_RUNTIME_CAPABILITY } from '../../../../../shared/bot-runtime-capabilities'
import type { Bot } from '../../../../../shared/bot-types'
import { wornBotOutfit } from '../../../../../shared/bots/bot-avatar-outfit'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { BotCreateParams } from '../../../../../shared/rpc-contract/bots-params'
import type { NewBotProjectField } from '../BotProjectPicker'
import { freeBotName } from '../sharing/new-bot-from-share'
import type { useBotAgentSetup } from '../use-bot-agent-setup'
import type { NewBotPicture } from '../use-new-bot-picture'

/** The bot a dialog opens as a copy of, with its uploaded picture (base64 PNG). */
export type NewBotCloneOf = { bot: Bot; picture?: string }

/** New bot's fields that a pick fills in. */
export type NewBotCloneFields = {
  name: string
  setName: (name: string) => void
  agentSetup: ReturnType<typeof useBotAgentSetup>
  projectField: NewBotProjectField
  picture: NewBotPicture
}

function fillPicture(bot: Bot, picture: NewBotPicture, current: () => boolean): void {
  const avatar = parseBotAvatar(bot.avatar)
  if (avatar?.kind === 'mascot') {
    const index = PICKABLE_BOT_MASCOT_IDS.indexOf(avatar.id)
    if (index !== -1) {
      picture.onChange({ kind: 'mascot', index })
      picture.onColorChange?.(bot.avatarColor ?? null)
      picture.onOutfitChange?.(wornBotOutfit(bot.avatarOutfit))
    }
  } else if (isUploadAvatar(bot.avatar)) {
    readBotAvatarPng(bot).then(
      (png) => {
        if (png && current()) {
          picture.onUpload(png, -1)
        }
      },
      () => {} // The mascot shown stays; the owner can pick another picture.
    )
  }
}

export type NewBotClone = {
  /** The computer's bots that can be copied; none where its Orca can't. */
  bots: readonly Bot[]
  source: Bot | null
  memory: boolean
  setMemory: (on: boolean) => void
  /** Copies `bot`, filling in the fields; null goes back to a plain new bot. */
  pick: (bot: Bot | null, fields: NewBotCloneFields) => void
  params: Pick<BotCreateParams, 'cloneFrom'>
  dirty: boolean
  reset: () => void
}

export function useNewBotClone(
  hostId: ExecutionHostId,
  hostBots: readonly Bot[],
  /** False for a bot made from something else: a template, an offer, a link. */
  offered: boolean,
  opened: NewBotCloneOf | undefined
): NewBotClone {
  const hostClones = useBotHostHas(hostId, BOTS_CLONE_RUNTIME_CAPABILITY)
  const openedId = opened?.bot.id ?? null
  const [sourceId, setSourceId] = useState(openedId)
  const [memory, setMemory] = useState(false)
  const latest = useRef(openedId)
  const bots = offered && hostClones ? hostBots : []
  const source = bots.find((bot) => bot.id === sourceId) ?? null
  const choose = (id: string | null): void => {
    latest.current = id
    setSourceId(id)
    setMemory(false)
  }
  return {
    bots,
    source,
    memory,
    setMemory,
    pick: (bot, { name, setName, agentSetup, projectField, picture }) => {
      const suggested = source && freeBotName(source.name, hostBots)
      const nameIsTheirs = name.trim() !== '' && name !== suggested
      choose(bot?.id ?? null)
      if (!nameIsTheirs) {
        setName(bot ? freeBotName(bot.name, hostBots) : '')
      }
      if (!bot) {
        agentSetup.reset()
        projectField.reset()
        picture.reset()
        return
      }
      const { agent, launch, permissionMode } = bot
      agentSetup.setSetup(
        { agent, ...(launch ? { launch } : {}), ...(permissionMode ? { permissionMode } : {}) },
        true
      )
      projectField.setProjectId(bot.projectId ?? null)
      fillPicture(bot, picture, () => latest.current === bot.id)
    },
    params: source
      ? { cloneFrom: { botId: source.id, ...(memory ? { memory: true as const } : {}) } }
      : {},
    dirty: sourceId !== openedId || memory,
    reset: () => choose(openedId)
  }
}
