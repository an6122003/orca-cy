// A chat's waiting prompt read from its journal now, and the person's answer sent through the chat
// host's respondToPrompt with the same fields and envelope a click on the chat's own card sends.
import { randomUUID } from 'node:crypto'
import { createStructuredAgentSessionOperationId } from '../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import { computeAgentSessionPayloadFingerprint } from '../../shared/agent-session/lifecycle/operations/agent-session-mutation-envelope'
import type { AgentJournalRenderItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import type { ActionPillAnswer, ActionPillPrompt } from '../../shared/action-pill/action-pill-types'
import type { ConversationChat } from '../external-conversations/external-conversation-chat'
import type { StructuredAgentSessionCaller } from '../native-chat/agent-session-wire/host/structured-agent-session-host-types'
import {
  actionPillChatPrompt,
  actionPillChatPromptKey,
  chatPromptAnswer
} from './action-pill-chat-prompt-view'

export type ActionPillConversation = {
  currentFence: number
  provider?: string
  location?: { executionHostId: string; workspaceId: string }
}

/** What the pill reads of the native-chat host, the same host the chat's own cards answer through. */
export type ActionPillChat = {
  publishedWork(
    sessionId: string
  ): { actionablePrompts: readonly AgentJournalRenderItem[] } | null | undefined
  currentWork(
    sessionId: string
  ): Promise<{ actionablePrompts(): readonly AgentJournalRenderItem[] } | null | undefined>
  respondToPrompt(
    caller: StructuredAgentSessionCaller,
    params: Parameters<ConversationChat['respondToPrompt']>[1]
  ): Promise<{ ok: boolean }>
  deps: { store: { getConversation(sessionId: string): ActionPillConversation | null } }
}

/** A person on this desktop, answering from the pill. */
const ACTION_PILL_CALLER: StructuredAgentSessionCaller = {
  callerKey: 'trusted-local:action-pill',
  userClient: 'desktop'
}

/** Why the journal first: the status publish keeps a chat's prompts only after a live read, and some
 *  republishes drop them, so a waiting question could read as nothing to answer. */
async function waitingPrompts(
  chat: ActionPillChat,
  sessionId: string
): Promise<readonly AgentJournalRenderItem[]> {
  const work = await chat.currentWork(sessionId).catch(() => null)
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

/** Answers the prompt the pill showed, only while that exact revision still waits. */
export async function answerActionPillChatPrompt(
  chat: ActionPillChat | null,
  sessionId: string,
  answer: ActionPillAnswer
): Promise<boolean> {
  if (!chat) {
    return false
  }
  const work = await chat.currentWork(sessionId).catch(() => null)
  const item = work
    ?.actionablePrompts()
    .find((entry) => actionPillChatPromptKey(entry) === answer.key)
  const conversation = chat.deps.store.getConversation(sessionId)
  const answering = item ? chatPromptAnswer(item, answer) : null
  if (!answering || !conversation) {
    return false
  }
  const { kind, fields } = answering
  try {
    const result = await chat.respondToPrompt(ACTION_PILL_CALLER, {
      ...fields,
      kind,
      envelope: {
        sessionId,
        clientOperationId: createStructuredAgentSessionOperationId(randomUUID),
        expectedRuntimeFence: conversation.currentFence,
        payloadFingerprint: computeAgentSessionPayloadFingerprint({
          method: `agentSession.respondTo:${kind}`,
          sessionId,
          fields
        })
      }
    })
    return result.ok
  } catch {
    return false
  }
}
