import * as z from 'zod'
import { bindDeferredRpcOperation, defineRpcOperation } from '../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../transport/rpc/rpc-operation-result-reader'

// The desktop sidebar's Sessions view, read from the computer (sessions-view-types.ts there).

const stateSchema = z.enum(['working', 'needs-you', 'unread']).nullable()
const chatSchema = z.object({ sessionId: z.string(), workspaceId: z.string() })
const resumeSchema = z.object({ providerSessionId: z.string(), workspaceId: z.string() })

const rowSchema = z.object({
  id: z.string(),
  title: z.string(),
  agent: z.string(),
  appLabel: z.string(),
  updatedAt: z.number().nullable(),
  state: stateSchema,
  statusLine: z.string().nullable(),
  nested: z.boolean(),
  fork: z.boolean().optional().catch(false),
  chat: chatSchema.nullable(),
  resume: resumeSchema.nullable(),
  // The computer can add the session's folder to Orca, then resume it; older ones never say so.
  prepareResume: z.boolean().optional().catch(false),
  // Older computers send neither: their list shows one profile's sessions and offers no switch.
  profileIds: z.array(z.string()).optional()
})

const profileSchema = z.object({ id: z.string(), label: z.string(), short: z.string() })

// A bot's picture fields, as the desktop stores them; one it can't read falls back to its initial.
const botSchema = z.object({
  id: z.string(),
  name: z.string(),
  avatar: z.string().nullable().catch(null),
  avatarColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$/)
    .nullable()
    .optional()
    .catch(null),
  avatarOutfit: z
    .string()
    .regex(/^[a-z0-9-]{1,40}$/)
    .nullable()
    .optional()
    .catch(null)
})

const groupSchema = z.object({
  key: z.string(),
  label: z.string(),
  rows: z.array(rowSchema),
  // Older desktops send neither; the icon is read as a project icon when drawn.
  mark: z.object({ icon: z.unknown(), color: z.string() }).nullable().optional().catch(null),
  bots: z.array(botSchema).optional().catch([])
})

const cloudSessionSchema = z.object({
  title: z.string(),
  // Older computers do not send it.
  project: z.string().nullable().optional().catch(null),
  depth: z.number().int().min(0).optional().catch(0),
  fork: z.boolean().optional().catch(false),
  origin: z.string(),
  updated: z.string(),
  model: z.string().nullable(),
  effort: z.string().nullable(),
  context: z.object({ used: z.number(), max: z.number() }).nullable(),
  state: stateSchema,
  chat: chatSchema.nullable(),
  // Its claude.ai page and the bots that have it; older computers send neither.
  webUrl: z.string().startsWith('https://claude.ai/').nullable().optional().catch(null),
  botIds: z.array(z.string()).nullable().optional().catch(null)
})

const cloudProfileSchema = z.object({
  id: z.string(),
  label: z.string(),
  problem: z.string().nullable(),
  sessions: z.array(cloudSessionSchema)
})

export type MobileSessionsViewRow = z.infer<typeof rowSchema>
export type MobileSessionsViewGroup = z.infer<typeof groupSchema>
export type MobileSessionsViewCloudSession = z.infer<typeof cloudSessionSchema>
export type MobileSessionsViewCloudProfile = z.infer<typeof cloudProfileSchema>
export type MobileSessionsViewChat = z.infer<typeof chatSchema>
export type MobileSessionsViewResume = z.infer<typeof resumeSchema>
export type MobileSessionsViewProfile = z.infer<typeof profileSchema>
export type MobileSessionsViewBot = z.infer<typeof botSchema>
export type MobileSessionsViewState = z.infer<typeof stateSchema>

export const sessionsViewSnapshotRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'sessionsView.mobile-snapshot',
    method: 'sessionsView.snapshot',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant(
      'snapshot',
      z.object({
        snapshot: z
          .object({
            groups: z.array(groupSchema),
            profiles: z.array(profileSchema).optional(),
            takenAt: z.number()
          })
          .nullable()
      })
    )
  })
)

export const sessionsViewCloudRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'sessionsView.mobile-cloud',
    method: 'sessionsView.cloud',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant(
      'cloud',
      z.object({
        profiles: z.array(cloudProfileSchema),
        bots: z.array(botSchema).optional().catch([])
      })
    )
  })
)

export const sessionsViewOpenCloudWrite = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'sessionsView.mobile-open-cloud',
    method: 'sessionsView.openCloud',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('open-cloud', z.object({ chat: chatSchema }))
  })
)

export const sessionsViewRedownloadCloudWrite = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'sessionsView.mobile-redownload-cloud',
    method: 'sessionsView.redownloadCloud',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('open-cloud', z.object({ chat: chatSchema }))
  })
)

export const sessionsViewGiveCloudWrite = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'sessionsView.mobile-give-cloud',
    method: 'sessionsView.giveCloud',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('give-cloud', z.object({}))
  })
)

export const sessionsViewPrepareResumeWrite = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'sessionsView.mobile-prepare-resume',
    method: 'sessionsView.prepareResume',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('prepare-resume', z.object({ resume: resumeSchema }))
  })
)
