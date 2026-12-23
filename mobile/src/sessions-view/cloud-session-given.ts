import type { MobileSessionsViewCloudProfile } from './sessions-view-operations'

/** The profiles with one session given to a bot, or taken back. */
export function withCloudSessionGiven(
  profiles: readonly MobileSessionsViewCloudProfile[],
  row: { profileId: string; title: string; botId: string },
  attached: boolean
): MobileSessionsViewCloudProfile[] {
  return profiles.map((profile) =>
    profile.id !== row.profileId
      ? profile
      : {
          ...profile,
          sessions: profile.sessions.map((session) => {
            if (session.title !== row.title || !session.botIds) {
              return session
            }
            const others = session.botIds.filter((id) => id !== row.botId)
            return { ...session, botIds: attached ? [...others, row.botId] : others }
          })
        }
  )
}
