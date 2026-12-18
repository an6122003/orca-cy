// A bot item's waiting ask as the pill shows it, and the person's answers as the one comment Orca's
// item view posts for them: a quick reply's label, picks joined, or "Question → answer" lines.
import {
  botItemPicksText,
  type BotItemQuestionShape,
  type BotItemQuickReply
} from '../../shared/bots/bot-item-ask'
import { botItemAnswersText } from '../../shared/bots/bot-item-answer-lines'
import { questionChoice } from '../../shared/action-pill/action-pill-choices'
import type {
  ActionPillAnswer,
  ActionPillPrompt,
  ActionPillQuestion
} from '../../shared/action-pill/action-pill-types'

/** The ask the agent waits on, by its comment's event id, and the lines of it still open. */
export type BotItemAskView = { askId: string; shape: BotItemQuestionShape; open: number[] }

// A question line or quick reply goes by its index; an ask holds at most a hundred of either.
const INDEX_ID = /^(0|[1-9]\d?)$/

function indexOf(id: string): number {
  return INDEX_ID.test(id) ? Number(id) : -1
}

/** Its open lines, each with its quick replies; a question with no lines takes typed words alone. */
export function botItemPrompt(ask: BotItemAskView): ActionPillPrompt {
  const { shape } = ask
  if (shape.decisions.length === 0) {
    return {
      kind: 'questions',
      key: ask.askId,
      questions: [
        { id: '0', text: shape.body, multi: false, choices: [], acceptsText: true, optional: false }
      ]
    }
  }
  const questions = ask.open.flatMap((index): ActionPillQuestion[] => {
    const decision = shape.decisions[index]
    return decision
      ? [
          {
            id: String(index),
            text: decision.question,
            multi: decision.multi === true,
            choices: decision.replies.map((reply, at) =>
              questionChoice(
                {
                  id: String(at),
                  label: reply.label,
                  ...(reply.detail ? { description: reply.detail } : {})
                },
                reply.recommended
              )
            ),
            acceptsText: true,
            optional: ask.open.length > 1
          }
        ]
      : []
  })
  const intro = shape.body.trim()
  return { kind: 'questions', key: ask.askId, ...(intro ? { intro } : {}), questions }
}

function lineWords(
  replies: readonly BotItemQuickReply[],
  multi: boolean,
  choiceIds: readonly string[],
  typed: string | undefined
): string | null | undefined {
  const picked = choiceIds.map((id) => replies[indexOf(id)])
  const picks = picked.filter((reply): reply is BotItemQuickReply => reply !== undefined)
  if (picks.length !== picked.length || (!multi && picks.length + (typed ? 1 : 0) > 1)) {
    return undefined
  }
  if (multi) {
    return botItemPicksText(replies, new Set(picks.map((reply) => reply.label)), typed) || null
  }
  return picks[0]?.label ?? typed ?? null
}

/** The comment for these answers, or null when they no longer fit the ask shown. */
export function botItemAnswerText(ask: BotItemAskView, answer: ActionPillAnswer): string | null {
  if (answer.kind !== 'answers' || answer.key !== ask.askId) {
    return null
  }
  const { shape } = ask
  if (shape.decisions.length === 0) {
    const [only] = answer.answers
    return answer.answers.length === 1 && only?.questionId === '0' && only.choiceIds.length === 0
      ? only.text?.trim() || null
      : null
  }
  const words: (string | null)[] = shape.decisions.map(() => null)
  for (const given of answer.answers) {
    const index = indexOf(given.questionId)
    const decision = shape.decisions[index]
    if (!decision || !ask.open.includes(index)) {
      return null
    }
    const line = lineWords(
      decision.replies,
      decision.multi === true,
      given.choiceIds,
      given.text?.trim() || undefined
    )
    if (line === undefined) {
      return null
    }
    words[index] = line
  }
  if (!words.some(Boolean)) {
    return null
  }
  return shape.decisions.length === 1 ? (words[0] ?? null) : botItemAnswersText(shape, words)
}
