// The phone's Sessions view: the desktop window answers, from the same sidebar it shows here.

import { defineMethod } from '../../core'
import {
  SessionsViewGiveCloudParams,
  SessionsViewOpenCloudParams,
  SessionsViewPrepareResumeParams
} from '../../../../../shared/rpc-contract/sessions-view/sessions-view-params'
import { getRuntimeDesktopSurface } from '../../../construction/runtime-desktop-surface'
import type { OrcaRuntimeService } from '../../../orca-runtime'
import {
  SESSIONS_VIEW_REPLY_CHANNEL,
  SESSIONS_VIEW_REQUEST_CHANNEL,
  type SessionsViewReply,
  type SessionsViewRequest
} from '../../../../../shared/sessions-view/sessions-view-types'

const NO_WINDOW = 'Open Orca on the computer to see its sessions.'
const READ_TIMEOUT_MS = 60_000
// Opening downloads the whole session from claude.ai first.
const OPEN_TIMEOUT_MS = 5 * 60_000
// Adding a folder as a project and loading its workspace.
const PREPARE_TIMEOUT_MS = 2 * 60_000

async function askDesktop(
  runtime: OrcaRuntimeService,
  request: SessionsViewRequest,
  timeoutMs: number
): Promise<SessionsViewReply> {
  const windowId = runtime.getAuthoritativeWindowId(NO_WINDOW)
  const answer = await getRuntimeDesktopSurface().requestRenderer<{
    requestId: string
    reply?: SessionsViewReply
  }>(windowId, {
    channel: SESSIONS_VIEW_REQUEST_CHANNEL,
    replyChannel: SESSIONS_VIEW_REPLY_CHANNEL,
    payload: { request },
    timeoutMs,
    timeoutMessage: 'Orca on the computer did not answer.'
  })
  const reply = answer.reply
  if (!reply) {
    throw new Error('Orca on the computer did not answer.')
  }
  if (reply.kind === 'error') {
    throw new Error(reply.message)
  }
  return reply
}

export const SESSIONS_VIEW_METHODS = [
  defineMethod({
    name: 'sessionsView.snapshot',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async (_params, { runtime }) =>
      askDesktop(runtime, { kind: 'snapshot' }, READ_TIMEOUT_MS)
  }),
  defineMethod({
    name: 'sessionsView.cloud',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async (_params, { runtime }) => askDesktop(runtime, { kind: 'cloud' }, READ_TIMEOUT_MS)
  }),
  defineMethod({
    name: 'sessionsView.openCloud',
    permission: 'workspace',
    share: 'not-shared',
    params: SessionsViewOpenCloudParams,
    handler: async (params, { runtime }) =>
      askDesktop(
        runtime,
        { kind: 'open-cloud', profileId: params.profileId, title: params.title },
        OPEN_TIMEOUT_MS
      )
  }),
  defineMethod({
    name: 'sessionsView.redownloadCloud',
    permission: 'workspace',
    share: 'not-shared',
    params: SessionsViewOpenCloudParams,
    handler: async (params, { runtime }) =>
      askDesktop(
        runtime,
        { kind: 'redownload-cloud', profileId: params.profileId, title: params.title },
        OPEN_TIMEOUT_MS
      )
  }),
  defineMethod({
    name: 'sessionsView.giveCloud',
    permission: 'workspace',
    share: 'not-shared',
    params: SessionsViewGiveCloudParams,
    handler: async (params, { runtime }) =>
      askDesktop(runtime, { kind: 'give-cloud', ...params }, READ_TIMEOUT_MS)
  }),
  // The phone names the row only; the computer reads its folder from its own session record.
  defineMethod({
    name: 'sessionsView.prepareResume',
    permission: 'workspace',
    share: 'not-shared',
    params: SessionsViewPrepareResumeParams,
    handler: async (params, { runtime }) =>
      askDesktop(runtime, { kind: 'prepare-resume', rowId: params.rowId }, PREPARE_TIMEOUT_MS)
  })
] as const
