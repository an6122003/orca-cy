// What the person has picked and typed for each question, and the answers it makes. A single-pick
// question takes one pick or typed words, never both, as Orca's own question card does.
import type {
  ActionPillQuestion,
  ActionPillQuestionAnswer
} from '../../../../shared/action-pill/action-pill-types'

export type QuestionDraft = { choiceIds: string[]; text: string }

export type QuestionDrafts = Readonly<Record<string, QuestionDraft>>

const EMPTY_DRAFT: QuestionDraft = { choiceIds: [], text: '' }

export function draftOf(drafts: QuestionDrafts, question: ActionPillQuestion): QuestionDraft {
  return drafts[question.id] ?? EMPTY_DRAFT
}

/** A pick replaces a single-pick question's answer and toggles a multi-pick one. */
export function pickChoice(
  drafts: QuestionDrafts,
  question: ActionPillQuestion,
  choiceId: string
): QuestionDrafts {
  const draft = draftOf(drafts, question)
  if (!question.multi) {
    return { ...drafts, [question.id]: { choiceIds: [choiceId], text: '' } }
  }
  const choiceIds = draft.choiceIds.includes(choiceId)
    ? draft.choiceIds.filter((id) => id !== choiceId)
    : [...draft.choiceIds, choiceId]
  return { ...drafts, [question.id]: { ...draft, choiceIds } }
}

/** Typed words stand beside a multi-pick question's picks, and instead of a single pick. */
export function typeAnswer(
  drafts: QuestionDrafts,
  question: ActionPillQuestion,
  text: string
): QuestionDrafts {
  const draft = draftOf(drafts, question)
  const choiceIds = question.multi || !text.trim() ? draft.choiceIds : []
  return { ...drafts, [question.id]: { choiceIds, text } }
}

function answerOf(
  question: ActionPillQuestion,
  draft: QuestionDraft
): ActionPillQuestionAnswer | null {
  const text = question.acceptsText ? draft.text.trim() : ''
  if (draft.choiceIds.length === 0 && !text) {
    return null
  }
  return { questionId: question.id, choiceIds: draft.choiceIds, ...(text ? { text } : {}) }
}

/** The answered questions, in order; null until every required one has an answer. */
export function questionAnswers(
  questions: readonly ActionPillQuestion[],
  drafts: QuestionDrafts
): ActionPillQuestionAnswer[] | null {
  const answers: ActionPillQuestionAnswer[] = []
  for (const question of questions) {
    const answer = answerOf(question, draftOf(drafts, question))
    if (answer) {
      answers.push(answer)
    } else if (!question.optional) {
      return null
    }
  }
  return answers.length > 0 ? answers : null
}
