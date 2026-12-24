// The bot Duplicate is open for, from its row's menu or its settings; New bot is mounted once, outside
// both, so it outlives the menu and a row that leaves the list.
import { useSyncExternalStore } from 'react'
import { readBotAvatarPng } from '@/lib/bot-avatar-rpc'
import { isUploadAvatar } from '../../../../../shared/bot-avatar'
import type { Bot } from '../../../../../shared/bot-types'

/** `picture` is its uploaded picture as base64 PNG, read first so New bot opens on it; `key` remounts the
 *  dialog when the same bot is duplicated again. */
export type DuplicateBotRequest = { bot: Bot; picture?: string; key: number }

let request: DuplicateBotRequest | null = null
let opened = 0
const listeners = new Set<() => void>()

function publish(next: DuplicateBotRequest | null): void {
  request = next
  for (const listener of listeners) {
    listener()
  }
}

export async function openDuplicateBot(bot: Bot): Promise<void> {
  opened += 1
  const key = opened
  // Without it the copy opens on a mascot; the picture is no reason not to open.
  const picture = isUploadAvatar(bot.avatar) ? await readBotAvatarPng(bot).catch(() => null) : null
  if (key === opened) {
    publish({ bot, key, ...(picture ? { picture } : {}) })
  }
}

export function closeDuplicateBot(): void {
  publish(null)
}

export function useDuplicateBotRequest(): DuplicateBotRequest | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => request
  )
}
