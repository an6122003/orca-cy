// A group's look on a phone, as its sidebar header draws it: the Orca project's mark and the bots
// that work on its folder.

import type { Bot } from '../../../../../shared/bots/bot-record-schemas'
import type { Repo } from '../../../../../shared/repository/repo-types'
import {
  repoMarkKey,
  type RepoMarkAppearance
} from '../../../../../shared/repository/appearance/repo-mark-appearance'
import type {
  SessionsViewBot,
  SessionsViewMark
} from '../../../../../shared/sessions-view/sessions-view-types'
import type { SidebarSessionsGroup } from './sidebar-sessions-groups'

/** A picture larger than this goes to the phone as the project's letters instead. */
const MAX_PHONE_IMAGE_CHARS = 64 * 1024

export type SessionsViewGroupLook = { mark: SessionsViewMark | null; bots: SessionsViewBot[] }

/** A bot as a phone draws it. */
export function sessionsViewBot(bot: Bot): SessionsViewBot {
  return {
    id: bot.id,
    name: bot.name,
    avatar: bot.avatar,
    avatarColor: bot.avatarColor,
    avatarOutfit: bot.avatarOutfit
  }
}

function phoneMark(repo: Repo, appearance: RepoMarkAppearance): SessionsViewMark {
  const { icon, color } = appearance
  if (icon.type === 'image' && icon.src.length > MAX_PHONE_IMAGE_CHARS) {
    return { icon: { type: 'letters', text: repo.displayName.slice(0, 2) }, color }
  }
  return { icon, color }
}

export function sessionsViewGroupLook(
  group: SidebarSessionsGroup,
  repos: readonly Repo[],
  appearances: ReadonlyMap<string, RepoMarkAppearance>,
  botsForFolder: (folder: string | null) => readonly Bot[]
): SessionsViewGroupLook {
  const repo = group.repoId ? repos.find((entry) => entry.id === group.repoId) : undefined
  const appearance = repo ? appearances.get(repoMarkKey(repo)) : undefined
  return {
    mark: repo && appearance ? phoneMark(repo, appearance) : null,
    bots: botsForFolder(repo?.path ?? group.folder ?? null).map(sessionsViewBot)
  }
}
