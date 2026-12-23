import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

/** A cloud row to open as a chat on the computer: its Claude profile and the title it shows. */
export const SessionsViewOpenCloudParams = lazyZodSchema(() =>
  z.object({ profileId: z.string().min(1).max(200), title: z.string().min(1).max(2000) }).strict()
)

/** A cloud row to add to a bot's list or take off it; the computer finds the session's ids itself. */
export const SessionsViewGiveCloudParams = lazyZodSchema(() =>
  z
    .object({
      profileId: z.string().min(1).max(200),
      title: z.string().min(1).max(2000),
      botId: z.string().min(1).max(200),
      attached: z.boolean()
    })
    .strict()
)

/** A row to open from a phone by adding its folder first; the computer reads the folder itself,
 *  so the phone names only the row. */
export const SessionsViewPrepareResumeParams = lazyZodSchema(() =>
  z.object({ rowId: z.string().min(1).max(8192) }).strict()
)
