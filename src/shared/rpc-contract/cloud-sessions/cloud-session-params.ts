import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import {
  CLOUD_SESSION_READ_MAX,
  CLOUD_SESSION_TEXT_MAX
} from '../../claude-remote/claude-cloud-session-command'

const Session = lazyZodSchema(() => z.string().min(1).max(200))

export const CloudSessionReadParams = lazyZodSchema(() =>
  z
    .object({
      session: Session,
      limit: z.number().int().min(1).max(CLOUD_SESSION_READ_MAX).optional()
    })
    .strict()
)

export const CloudSessionSendParams = lazyZodSchema(() =>
  z.object({ session: Session, text: z.string().min(1).max(CLOUD_SESSION_TEXT_MAX) }).strict()
)
