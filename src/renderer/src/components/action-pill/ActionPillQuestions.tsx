import { useId, useState } from 'react'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import type {
  ActionPillPrompt,
  ActionPillQuestion,
  ActionPillQuestionAnswer
} from '../../../../shared/action-pill/action-pill-types'
import {
  draftOf,
  pickChoice,
  questionAnswers,
  typeAnswer,
  type QuestionDraft,
  type QuestionDrafts
} from './action-pill-question-drafts'
import { OptionTile, SubmitButton, isBusy, type SendState } from './ActionPillChoices'

type QuestionsPromptValue = Extract<ActionPillPrompt, { kind: 'questions' }>

/** The send button's target, apart from any choice id. */
const SUBMIT_TARGET = 'action-pill:submit'

/** Every question an ask carries, answered together: picks, several where allowed, and typed words.
 *  One single-pick question sends on the pick, as a tap on Orca's own card does. */
export function QuestionsPrompt({
  prompt,
  send,
  onSubmit
}: {
  prompt: QuestionsPromptValue
  send: SendState
  onSubmit: (target: string, answers: ActionPillQuestionAnswer[]) => void
}): React.JSX.Element {
  const [drafts, setDrafts] = useState<QuestionDrafts>({})
  const [only] = prompt.questions
  const quick =
    prompt.questions.length === 1 && only !== undefined && !only.multi && only.choices.length > 0
  const answers = questionAnswers(prompt.questions, drafts)
  const submit = (): void => {
    if (answers && !isBusy(send)) {
      onSubmit(SUBMIT_TARGET, answers)
    }
  }
  return (
    <div className="flex flex-col gap-3">
      {prompt.intro ? <p className="whitespace-pre-wrap break-words">{prompt.intro}</p> : null}
      {prompt.questions.map((question, index) => (
        <QuestionBlock
          key={question.id}
          question={question}
          number={prompt.questions.length > 1 ? index + 1 : null}
          draft={draftOf(drafts, question)}
          send={send}
          onPick={(choiceId) => {
            if (quick) {
              onSubmit(choiceId, [{ questionId: question.id, choiceIds: [choiceId] }])
            } else {
              setDrafts((current) => pickChoice(current, question, choiceId))
            }
          }}
          onType={(text) => setDrafts((current) => typeAnswer(current, question, text))}
          onEnter={submit}
        />
      ))}
      {quick && !only.acceptsText ? null : (
        <SubmitButton
          ready={answers !== null}
          send={send}
          target={SUBMIT_TARGET}
          onSubmit={submit}
        />
      )}
    </div>
  )
}

function QuestionBlock({
  question,
  number,
  draft,
  send,
  onPick,
  onType,
  onEnter
}: {
  question: ActionPillQuestion
  number: number | null
  draft: QuestionDraft
  send: SendState
  onPick: (choiceId: string) => void
  onType: (text: string) => void
  onEnter: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const labelId = useId()
  const hasChoices = question.choices.length > 0
  return (
    <div role="group" aria-labelledby={labelId} className="flex min-w-0 flex-col gap-1.5">
      {question.header ? (
        <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          {question.header}
        </span>
      ) : null}
      <p id={labelId} className="font-medium whitespace-pre-wrap break-words">
        {number === null ? null : <span className="text-muted-foreground">{number}. </span>}
        {question.text}
        {question.optional ? (
          <span className="ml-1.5 text-xs font-normal text-muted-foreground">
            {t('actionPill.questions.optional', 'Optional')}
          </span>
        ) : null}
      </p>
      {question.multi ? (
        <p className="-mt-1 text-xs text-muted-foreground">
          {t('actionPill.questions.pickAny', 'Pick any that apply')}
        </p>
      ) : null}
      {question.choices.map((choice, index) => (
        <OptionTile
          key={choice.id}
          choice={choice}
          index={index}
          multi={question.multi}
          selected={draft.choiceIds.includes(choice.id)}
          send={send}
          onPick={() => onPick(choice.id)}
        />
      ))}
      {question.acceptsText ? (
        <Textarea
          rows={hasChoices ? 1 : 3}
          value={draft.text}
          disabled={isBusy(send)}
          aria-labelledby={labelId}
          placeholder={
            hasChoices
              ? t('components.native-chat.question.otherPlaceholder', 'Type your answer')
              : t('actionPill.reply.placeholder', 'Type a reply')
          }
          onChange={(event) => onType(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              onEnter()
            }
          }}
        />
      ) : null}
    </div>
  )
}
