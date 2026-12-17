import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

/** A cloud row to open as a chat on the computer: its Claude profile and the title it shows. */
export const SessionsViewOpenCloudParams = lazyZodSchema(() =>
  z.object({ profileId: z.string().min(1).max(200), title: z.string().min(1).max(2000) }).strict()
)
