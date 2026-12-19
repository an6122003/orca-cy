// An access request as the pill shows it, and its answer closed with bots.access.decide, the call
// the bot's People with access makes once the owner confirms.
import {
  accessRequestIdentity,
  accessRequestPerson,
  type AccessRequestGrant
} from '../../shared/bots/bot-access-request'
import { botAccessCopy } from '../../shared/bots/bot-access-copy'
import { CONNECTOR_SOURCE_NAMES } from '../../shared/connectors/external-conversation-link'
import type {
  BotAccessDecision,
  ConnectorAccessRequest
} from '../../shared/connector-bot-access-contract'
import {
  ACTION_PILL_ACCESS_DECLINE,
  ACTION_PILL_ACCESS_GRANT,
  type ActionPillAnswer,
  type ActionPillAnswerResult,
  type ActionPillPrompt
} from '../../shared/action-pill/action-pill-types'
import type { ActionPillRpc } from './action-pill-rpc'

/** How a grant would change the bot's people (grantAccessRequest): a full list takes no one. */
export type AccessGrantKind = AccessRequestGrant['kind']

export function accessPrompt(
  botName: string,
  request: ConnectorAccessRequest,
  grant: AccessGrantKind
): ActionPillPrompt {
  const identity = accessRequestIdentity(request)
  return {
    kind: 'access',
    key: request.requestId,
    person: accessRequestPerson(request),
    ...(identity ? { identity } : {}),
    botName,
    place: botAccessCopy('place', {
      connector: CONNECTOR_SOURCE_NAMES[request.source],
      workspace: request.workspaceName
    }),
    full: grant === 'full'
  }
}

/** The decision an answer names, refused for a grant the bot's full list can't take. */
export function accessDecision(
  request: ConnectorAccessRequest,
  grant: AccessGrantKind,
  answer: ActionPillAnswer
): BotAccessDecision | null {
  if (answer.kind !== 'choice' || answer.key !== request.requestId) {
    return null
  }
  if (answer.choiceId === ACTION_PILL_ACCESS_DECLINE) {
    return 'declined'
  }
  return answer.choiceId === ACTION_PILL_ACCESS_GRANT && grant !== 'full' ? 'granted' : null
}

/** A request that no longer waits (answered, expired) is closed anyway, as Orca's own answer counts it. */
function decided(result: unknown): ActionPillAnswerResult {
  if (!result || typeof result !== 'object' || !('ok' in result)) {
    return { ok: false }
  }
  if (result.ok === true) {
    return { ok: true }
  }
  return 'error' in result && result.error === 'expired' ? { ok: true, gone: true } : { ok: false }
}

async function decide(
  rpc: ActionPillRpc,
  request: ConnectorAccessRequest,
  decision: BotAccessDecision
): Promise<ActionPillAnswerResult> {
  const response = await rpc('bots.access.decide', {
    requestId: request.requestId,
    decision
  }).catch(() => null)
  return response?.ok === true ? decided(response.result) : { ok: false }
}

export async function answerAccessRequest(
  rpc: ActionPillRpc,
  request: ConnectorAccessRequest,
  grant: AccessGrantKind,
  answer: ActionPillAnswer
): Promise<ActionPillAnswerResult> {
  const decision = accessDecision(request, grant, answer)
  return decision ? decide(rpc, request, decision) : { ok: false }
}

/** The request's Decline, from the list as from its prompt. */
export function declineAccessRequest(
  rpc: ActionPillRpc,
  request: ConnectorAccessRequest
): Promise<ActionPillAnswerResult> {
  return decide(rpc, request, 'declined')
}
