// A chat's waiting prompt as the pill shows it, and the pill's answer turned into the fields the
// chat's own approval or question card sends for it.
import {
  agentSessionPromptQuestions,
  isValidAgentSessionQuestionAnswers
} from '../../shared/agent-session/requests/prompts/agent-session-question-answer'
import { structuredQuestionAnswers } from '../../shared/native-chat/input/questions/structured-agent-question-card'
import type { AskAnswerSelection } from '../../shared/native-chat/input/questions/native-chat-ask-answer'
import type {
  AgentJournalQuestion,
  AgentJournalRenderItem
} from '../../shared/agent-session/journal/agent-session-journal-types'
import type {
  ActionPillAnswer,
  ActionPillPrompt,
  ActionPillQuestion
} from '../../shared/action-pill/action-pill-types'
import { approvalChoices, questionChoice } from '../../shared/action-pill/action-pill-choices'
import type { AgentSessionPromptRequest } from '../native-chat/agent-session-wire/operations/structured-agent-session-turns-prompt'
import { formatConnectorApprovalSummary } from '../external-conversations/external-conversation-approval-summary'

export type ChatPromptAnswer = {
  kind: AgentSessionPromptRequest['kind']
  fields: Omit<AgentSessionPromptRequest, 'kind'>
}

type PromptRef = Pick<AgentJournalRenderItem, 'itemId' | 'revision'>

/** Names the prompt at the revision shown, so an answer to one that changed since is refused. */
export function actionPillChatPromptKey(item: PromptRef): string {
  return `${item.revision}:${item.itemId}`
}

/** The prompt a key names, whatever its revision; item ids may hold colons, revisions don't. */
export function actionPillChatPromptItemId(key: string): string | null {
  const split = key.indexOf(':')
  return split > 0 && split < key.length - 1 ? key.slice(split + 1) : null
}

function answerable(question: AgentJournalQuestion): boolean {
  return question.options.length > 0 || Boolean(question.freeTextQuestionId)
}

function questionView(question: AgentJournalQuestion, count: number): ActionPillQuestion {
  return {
    id: question.id,
    ...(question.header ? { header: question.header } : {}),
    text: question.question,
    multi: question.multiSelect,
    choices: question.options.map((option) => questionChoice(option)),
    acceptsText: Boolean(question.freeTextQuestionId),
    optional: count > 1 && question.skippable === true
  }
}

/** The prompt in full: an approval with its options, or every question an ask carries. Null for a
 *  prompt no control here can complete. */
export function actionPillChatPrompt(item: AgentJournalRenderItem): ActionPillPrompt | null {
  const { body } = item
  const key = actionPillChatPromptKey(item)
  if (body.kind === 'approval') {
    const tool = body.displayName || body.title
    const summary = formatConnectorApprovalSummary(body, tool, { markdown: false })
    return body.options.length > 0
      ? {
          kind: 'approval',
          key,
          tool,
          ...(summary ? { summary } : {}),
          choices: approvalChoices(body.options)
        }
      : null
  }
  if (body.kind !== 'question') {
    return null
  }
  const questions = agentSessionPromptQuestions(body)
  const blocked = questions.some((question) => !question.skippable && !answerable(question))
  return questions.length > 0 && !blocked && questions.some(answerable)
    ? {
        kind: 'questions',
        key,
        questions: questions.map((question) => questionView(question, questions.length))
      }
    : null
}

function selectionsOf(
  questions: readonly AgentJournalQuestion[],
  answer: Extract<ActionPillAnswer, { kind: 'answers' }>
): AskAnswerSelection[] | null {
  if (answer.answers.some(({ questionId }) => !questions.some(({ id }) => id === questionId))) {
    return null
  }
  const selections: AskAnswerSelection[] = []
  for (const question of questions) {
    const given = answer.answers.find(({ questionId }) => questionId === question.id)
    const indices = (given?.choiceIds ?? []).map((id) =>
      question.options.findIndex((option) => option.id === id)
    )
    const text = given?.text?.trim() ? given.text : undefined
    if (
      indices.some((index) => index < 0) ||
      (text !== undefined && !question.freeTextQuestionId)
    ) {
      return null
    }
    selections.push({ indices, ...(text !== undefined ? { other: text } : {}) })
  }
  return selections
}

/** The answer as the chat's card would send it, checked against the prompt as it stands. */
export function chatPromptAnswer(
  item: AgentJournalRenderItem,
  answer: ActionPillAnswer
): ChatPromptAnswer | null {
  const target = { itemId: item.itemId, expectedRevision: item.revision }
  const { body } = item
  if (body.kind === 'approval') {
    return answer.kind === 'choice' && body.options.some(({ id }) => id === answer.choiceId)
      ? { kind: 'approval', fields: { ...target, optionId: answer.choiceId } }
      : null
  }
  if (body.kind !== 'question' || answer.kind !== 'answers') {
    return null
  }
  const questions = agentSessionPromptQuestions(body)
  const selections = selectionsOf(questions, answer)
  const answers = selections ? structuredQuestionAnswers(questions, selections) : null
  return answers && isValidAgentSessionQuestionAnswers(questions, answers)
    ? { kind: 'question', fields: { ...target, answers } }
    : null
}
