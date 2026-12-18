// A chat's waiting prompt as the pill shows it, and the person's answer sent through the chat host's
// respondToPrompt with the same fields and envelope a click on the chat's own approval card sends.
import { randomUUID } from 'node:crypto'
import { createStructuredAgentSessionOperationId } from '../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import { computeAgentSessionPayloadFingerprint } from '../../shared/agent-session/lifecycle/operations/agent-session-mutation-envelope'
import { agentSessionPromptQuestions } from '../../shared/agent-session/requests/prompts/agent-session-question-answer'
import type {
  AgentJournalQuestion,
  AgentJournalRenderItem
} from '../../shared/agent-session/journal/agent-session-journal-types'
import type {
  ActionPillAnswer,
  ActionPillDetail,
  ActionPillOption
} from '../../shared/action-pill/action-pill-types'
import type { ConversationChat } from '../external-conversations/external-conversation-chat'
import type { StructuredAgentSessionCaller } from '../native-chat/agent-session-wire/host/structured-agent-session-host-types'
import type { AgentSessionPromptRequest } from '../native-chat/agent-session-wire/operations/structured-agent-session-turns-prompt'
import { formatConnectorApprovalSummary } from '../external-conversations/external-conversation-approval-summary'

/** What the pill reads of the native-chat host, the same host the chat's approval cards answer through. */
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
  deps: { store: { getConversation(sessionId: string): { currentFence: number } | null } }
}

/** A person on this desktop, answering from the pill. */
const ACTION_PILL_CALLER: StructuredAgentSessionCaller = {
  callerKey: 'trusted-local:action-pill',
  userClient: 'desktop'
}

type PromptAnswer = {
  kind: AgentSessionPromptRequest['kind']
  fields: Omit<AgentSessionPromptRequest, 'kind'>
}

const QUESTION_TEXT_LIMIT = 2_000

function optionsOf(options: readonly ActionPillOption[]): ActionPillOption[] {
  return options.map(({ id, label, description }) => ({
    id,
    label,
    ...(description ? { description } : {})
  }))
}

/** One question with one pick, or a typed reply: the shapes a small panel can ask well. */
function singleQuestion(item: AgentJournalRenderItem): AgentJournalQuestion | null {
  if (item.body.kind !== 'question') {
    return null
  }
  const questions = agentSessionPromptQuestions(item.body)
  const [question] = questions
  return questions.length === 1 &&
    question &&
    !question.multiSelect &&
    (question.options.length > 0 || question.freeTextQuestionId)
    ? question
    : null
}

function questionsText(item: AgentJournalRenderItem): string | undefined {
  if (item.body.kind !== 'question') {
    return undefined
  }
  const text = agentSessionPromptQuestions(item.body)
    .map((question) => [question.header, question.question].filter(Boolean).join('\n'))
    .join('\n\n')
    .trim()
  return text ? text.slice(0, QUESTION_TEXT_LIMIT) : undefined
}

export function actionPillPromptDetail(item: AgentJournalRenderItem): ActionPillDetail {
  const { body } = item
  if (body.kind === 'approval') {
    const tool = body.displayName || body.title
    const summary = formatConnectorApprovalSummary(body, tool, { markdown: false })
    return {
      kind: 'prompt',
      prompt: {
        kind: 'approval',
        itemId: item.itemId,
        revision: item.revision,
        tool,
        ...(summary ? { summary } : {}),
        options: optionsOf(body.options)
      }
    }
  }
  const question = singleQuestion(item)
  if (!question) {
    return { kind: 'open-only', text: questionsText(item) }
  }
  return {
    kind: 'prompt',
    prompt: {
      kind: 'question',
      itemId: item.itemId,
      revision: item.revision,
      question: question.question,
      ...(question.header ? { header: question.header } : {}),
      options: optionsOf(question.options),
      acceptsText: Boolean(question.freeTextQuestionId)
    }
  }
}

/** The chat's first waiting prompt, as of its last status publish. */
export function readActionPillChatDetail(
  chat: ActionPillChat | null,
  sessionId: string
): ActionPillDetail | null {
  const item = chat?.publishedWork(sessionId)?.actionablePrompts[0]
  return item ? actionPillPromptDetail(item) : null
}

function answerFields(item: AgentJournalRenderItem, answer: ActionPillAnswer): PromptAnswer | null {
  const target = { itemId: item.itemId, expectedRevision: item.revision }
  if (item.body.kind === 'approval') {
    const optionId = 'optionId' in answer ? answer.optionId : null
    return optionId && item.body.options.some((option) => option.id === optionId)
      ? { kind: 'approval', fields: { ...target, optionId } }
      : null
  }
  const question = singleQuestion(item)
  if (!question) {
    return null
  }
  if ('text' in answer) {
    return question.freeTextQuestionId
      ? {
          kind: 'question',
          fields: {
            ...target,
            answers: [{ questionId: question.id, optionIds: [], other: answer.text }]
          }
        }
      : null
  }
  return question.options.some((option) => option.id === answer.optionId)
    ? {
        kind: 'question',
        fields: { ...target, answers: [{ questionId: question.id, optionIds: [answer.optionId] }] }
      }
    : null
}

/** Answers the prompt the pill showed, only while that exact revision still waits. */
export async function answerActionPillChatPrompt(
  chat: ActionPillChat | null,
  sessionId: string,
  answer: ActionPillAnswer
): Promise<boolean> {
  const work = await chat?.currentWork(sessionId)
  const item = work
    ?.actionablePrompts()
    .find(({ itemId, revision }) => itemId === answer.itemId && revision === answer.revision)
  const conversation = chat?.deps.store.getConversation(sessionId)
  const answering = item ? answerFields(item, answer) : null
  if (!chat || !answering || !conversation) {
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
