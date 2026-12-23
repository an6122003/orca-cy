// What `orca cloud-session` asks: the claude.ai cloud sessions given to a bot or opened here.

import { defineMethod } from '../../core'
import {
  CloudSessionReadParams,
  CloudSessionSendParams
} from '../../../../../shared/rpc-contract/cloud-sessions/cloud-session-params'
import { CLOUD_SESSION_READ_DEFAULT } from '../../../../../shared/claude-remote/claude-cloud-session-command'
import {
  listCloudSessions,
  readCloudSession,
  sendToCloudSession
} from '../../../../claude-remote/claude-remote-session-access'

export const CLOUD_SESSION_METHODS = [
  defineMethod({
    name: 'cloudSession.list',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: () => listCloudSessions()
  }),
  defineMethod({
    name: 'cloudSession.read',
    permission: 'workspace',
    share: 'not-shared',
    params: CloudSessionReadParams,
    handler: (params) =>
      readCloudSession(params.session, params.limit ?? CLOUD_SESSION_READ_DEFAULT)
  }),
  defineMethod({
    name: 'cloudSession.send',
    permission: 'workspace',
    share: 'not-shared',
    params: CloudSessionSendParams,
    handler: (params) => sendToCloudSession(params.session, params.text)
  })
] as const
