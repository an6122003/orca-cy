// A chat's waiting prompt read from its journal now, and what the person does with it sent through
// the chat host as the chat's own card sends it: an answer (respondToPrompt), the card's Cancel
// (cancel with the prompt named), or the async question's Skip (skipAsyncQuestions).
import { randomUUID } from 'node:crypto'
import { createStructuredAgentSessionOperationId } from '../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import { computeAgentSessionPayloadFingerprint } from '../../shared/agent-session/lifecycle/operations/agent-session-mutation-envelope'
import type { AgentJournalRenderItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import type {
  AgentSessionMutationEnvelope,
  AgentSessionStatusSummary
} from '../../shared/agent-session/agent-session-wire'
import type {
  ActionPillAnswer,
  ActionPillAnswerResult,
  ActionPillPrompt
} from '../../shared/action-pill/action-pill-types'
import type { ConversationChat } from '../external-conversations/external-conversation-chat'
import type { StructuredAgentSessionCaller } from '../native-chat/agent-session-wire/host/structured-agent-session-host-types'
import {
  actionPillChatPrompt,
  actionPillChatPromptItemId,
  actionPillChatPromptKey,
  chatPromptAnswer
} from './action-pill-chat-prompt-view'

export type ActionPillConversation = {
  currentFence: number
  provider?: string
  location?: { executionHostId: string; workspaceId: string }
}

type ChatWork = {
  actionablePrompts(): readonly AgentJournalRenderItem[]
  activeTurnId?(): string | null
}

/** What the pill reads of the native-chat host, the same host the chat's own cards answer through. */
export type ActionPillChat = {
  publishedWork(
    sessionId: string
  ): { actionablePrompts: readonly AgentJournalRenderItem[] } | null | undefined
  currentWork(sessionId: string): Promise<ChatWork | null | undefined>
  readStatusSummary(
    sessionId: string
  ): Pick<AgentSessionStatusSummary, 'status' | 'awaitsAnswer' | 'awaitsQuestion'> | undefined
  respondToPrompt(
    caller: StructuredAgentSessionCaller,
    params: Parameters<ConversationChat['respondToPrompt']>[1]
  ): Promise<{ ok: boolean }>
  cancel(
    caller: StructuredAgentSessionCaller,
    params: Parameters<ConversationChat['cancel']>[1]
  ): Promise<{ ok: boolean }>
  skipAsyncQuestions(sessionId: string, itemId: string): Promise<unknown>
  deps: { store: { getConversation(sessionId: string): ActionPillConversation | null } }
}

/** A person on this desktop, answering from the pill. */
const ACTION_PILL_CALLER: StructuredAgentSessionCaller = {
  callerKey: 'trusted-local:action-pill',
  userClient: 'desktop'
}

const REFUSED: ActionPillAnswerResult = { ok: false }

/** Undefined when the read failed; null when the chat isn't open here, so nothing in it waits. */
async function readWork(
  chat: ActionPillChat,
  sessionId: string
): Promise<ChatWork | null | undefined> {
  return chat.currentWork(sessionId).then(
    (work) => work ?? null,
    () => undefined
  )
}

/** Why the journal first: the status publish keeps a chat's prompts only after a live read, and some
 *  republishes drop them, so a waiting question could read as nothing to answer. */
async function waitingPrompts(
  chat: ActionPillChat,
  sessionId: string
): Promise<readonly AgentJournalRenderItem[]> {
  const work = await readWork(chat, sessionId)
  return work ? work.actionablePrompts() : (chat.publishedWork(sessionId)?.actionablePrompts ?? [])
}

/** The chat's first waiting prompt the pill can answer in place. */
export async function readActionPillChatPrompt(
  chat: ActionPillChat | null,
  sessionId: string
): Promise<ActionPillPrompt | null> {
  if (!chat) {
    return null
  }
  for (const item of await waitingPrompts(chat, sessionId)) {
    const prompt = actionPillChatPrompt(item)
    if (prompt) {
      return prompt
    }
  }
  return null
}

/** After a refusal: a prompt no longer waiting is done all the same, never a failure to shake at; one
 *  still waiting at another revision is read again. */
async function settleRefusal(
  chat: ActionPillChat,
  sessionId: string,
  key: string
): Promise<ActionPillAnswerResult> {
  const work = await readWork(chat, sessionId)
  if (work === undefined) {
    return REFUSED
  }
  const prompts = work?.actionablePrompts() ?? []
  if (prompts.some((item) => actionPillChatPromptKey(item) === key)) {
    return REFUSED
  }
  const itemId = actionPillChatPromptItemId(key)
  return prompts.some((item) => item.itemId === itemId)
    ? { ok: false, changed: true }
    : { ok: true, gone: true }
}

function envelopeFor(
  sessionId: string,
  conversation: ActionPillConversation,
  method: string,
  fields: Record<string, unknown>
): AgentSessionMutationEnvelope {
  return {
    sessionId,
    clientOperationId: createStructuredAgentSessionOperationId(randomUUID),
    expectedRuntimeFence: conversation.currentFence,
    payloadFingerprint: computeAgentSessionPayloadFingerprint({ method, sessionId, fields })
  }
}

/** Answers the prompt the pill showed, only while that exact revision still waits. */
export async function answerActionPillChatPrompt(
  chat: ActionPillChat | null,
  sessionId: string,
  answer: ActionPillAnswer
): Promise<ActionPillAnswerResult> {
  if (!chat) {
    return REFUSED
  }
  const work = await readWork(chat, sessionId)
  const item = work
    ?.actionablePrompts()
    .find((entry) => actionPillChatPromptKey(entry) === answer.key)
  const conversation = chat.deps.store.getConversation(sessionId)
  const answering = item ? chatPromptAnswer(item, answer) : null
  if (!item || !conversation) {
    return settleRefusal(chat, sessionId, answer.key)
  }
  if (!answering) {
    return REFUSED
  }
  const { kind, fields } = answering
  try {
    const result = await chat.respondToPrompt(ACTION_PILL_CALLER, {
      ...fields,
      kind,
      envelope: envelopeFor(sessionId, conversation, `agentSession.respondTo:${kind}`, fields)
    })
    return result.ok ? { ok: true } : await settleRefusal(chat, sessionId, answer.key)
  } catch {
    return settleRefusal(chat, sessionId, answer.key)
  }
}

/** The chat card's Cancel: the prompt shown (`key`), else the first one waiting, at its revision. */
export async function cancelActionPillChatPrompt(
  chat: ActionPillChat | null,
  sessionId: string,
  key?: string
): Promise<ActionPillAnswerResult> {
  if (!chat) {
    return REFUSED
  }
  const work = await readWork(chat, sessionId)
  if (work === undefined) {
    return REFUSED
  }
  const prompts = work?.actionablePrompts() ?? []
  const item = key ? prompts.find((entry) => actionPillChatPromptKey(entry) === key) : prompts[0]
  const conversation = chat.deps.store.getConversation(sessionId)
  if (!item || !conversation) {
    return key ? settleRefusal(chat, sessionId, key) : { ok: true, gone: true }
  }
  const turnId = work?.activeTurnId?.() ?? undefined
  const fields = {
    ...(turnId ? { turnId } : {}),
    prompt: { itemId: item.itemId, expectedRevision: item.revision }
  }
  const shown = actionPillChatPromptKey(item)
  try {
    const result = await chat.cancel(ACTION_PILL_CALLER, {
      ...fields,
      envelope: envelopeFor(sessionId, conversation, 'agentSession.cancel', fields)
    })
    return result.ok ? { ok: true } : await settleRefusal(chat, sessionId, shown)
  } catch {
    return settleRefusal(chat, sessionId, shown)
  }
}

/** The chat's Skip on its async question, saved by the host so every device and the status agree. */
export async function skipActionPillChatQuestion(
  chat: ActionPillChat | null,
  sessionId: string
): Promise<ActionPillAnswerResult> {
  if (!chat) {
    return REFUSED
  }
  const summary = chat.readStatusSummary(sessionId)
  const question = summary?.awaitsAnswer === true ? summary.awaitsQuestion : undefined
  if (!question) {
    return { ok: true, gone: true }
  }
  try {
    await chat.skipAsyncQuestions(sessionId, question.itemId)
    return { ok: true }
  } catch {
    return REFUSED
  }
}
