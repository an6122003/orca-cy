import { useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { BOT_ACCESS_COPY } from '../../../../shared/bots/bot-access-copy'
import {
  ACTION_PILL_ACCESS_DECLINE,
  ACTION_PILL_ACCESS_GRANT,
  type ActionPillChoice,
  type ActionPillPrompt,
  type ActionPillQuestionAnswer
} from '../../../../shared/action-pill/action-pill-types'
import { ChoiceButton, type SendState } from './ActionPillChoices'
import { QuestionsPrompt } from './ActionPillQuestions'

export type PromptAnswer =
  | { kind: 'choice'; choiceId: string }
  | { kind: 'answers'; answers: ActionPillQuestionAnswer[] }

type PromptViewProps = {
  prompt: ActionPillPrompt
  send: SendState
  /** `target` names the pressed control, for its spinner and check. */
  onAnswer: (target: string, answer: PromptAnswer) => void
}

/** A waiting prompt in full, answered here through the same call Orca's own card makes. */
export function PromptView({ prompt, send, onAnswer }: PromptViewProps): React.JSX.Element {
  const pick = (choiceId: string): void => onAnswer(choiceId, { kind: 'choice', choiceId })
  switch (prompt.kind) {
    case 'approval':
      return <ApprovalPrompt prompt={prompt} send={send} onPick={pick} />
    case 'access':
      return <AccessPrompt prompt={prompt} send={send} onPick={pick} />
    case 'questions':
      return (
        <QuestionsPrompt
          prompt={prompt}
          send={send}
          onSubmit={(target, answers) => onAnswer(target, { kind: 'answers', answers })}
        />
      )
  }
}

function ApprovalPrompt({
  prompt,
  send,
  onPick
}: {
  prompt: Extract<ActionPillPrompt, { kind: 'approval' }>
  send: SendState
  onPick: (choiceId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-col gap-2.5">
      <p className="font-medium break-words">
        {t('actionPill.approval.title', 'Allow {{tool}}?', { tool: prompt.tool })}
      </p>
      {prompt.summary ? (
        <pre className="scrollbar-sleek max-h-44 overflow-auto rounded-md bg-foreground/5 px-2.5 py-2 font-mono text-[11.5px] leading-snug whitespace-pre-wrap break-words">
          {prompt.summary}
        </pre>
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        {prompt.choices.map((choice) => (
          <ChoiceButton
            key={choice.id}
            choice={choice}
            send={send}
            onPick={() => onPick(choice.id)}
          />
        ))}
      </div>
    </div>
  )
}

/** Like the bot's own request row: Review… shows what a grant allows before Give access sends it. */
function AccessPrompt({
  prompt,
  send,
  onPick
}: {
  prompt: Extract<ActionPillPrompt, { kind: 'access' }>
  send: SendState
  onPick: (choiceId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [reviewing, setReviewing] = useState(false)
  const decline: Pick<ActionPillChoice, 'id' | 'label' | 'tone'> = {
    id: ACTION_PILL_ACCESS_DECLINE,
    label: reviewing
      ? t('bots.access.reject', BOT_ACCESS_COPY.reject)
      : t('bots.accessRequest.decline', BOT_ACCESS_COPY.decline),
    tone: 'deny'
  }
  return (
    <div className="flex flex-col gap-2.5">
      <p className="font-medium break-words">
        {reviewing
          ? t('bots.access.titleOne', BOT_ACCESS_COPY.titleOne, {
              person: prompt.person,
              name: prompt.botName
            })
          : t('actionPill.item.access', '{{person}} asks to use {{name}}', {
              person: prompt.person,
              name: prompt.botName
            })}
      </p>
      <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
        {prompt.identity ? <span className="break-all">{prompt.identity}</span> : null}
        {prompt.place ? <span className="break-words">{prompt.place}</span> : null}
      </div>
      {reviewing ? (
        <p className="orca-action-pill-rise flex items-start gap-2 text-xs leading-5 font-medium text-destructive">
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {t('bots.access.confirmWarning', BOT_ACCESS_COPY.confirmWarning, {
            computer: t('bots.access.thisComputer', BOT_ACCESS_COPY.thisComputer)
          })}
        </p>
      ) : null}
      {prompt.full ? (
        <p className="text-xs text-muted-foreground">
          {t('bots.accessRequest.full', BOT_ACCESS_COPY.full, { person: prompt.person })}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        {prompt.full ? null : reviewing ? (
          <ChoiceButton
            choice={{
              id: ACTION_PILL_ACCESS_GRANT,
              label: t('bots.access.confirm', BOT_ACCESS_COPY.confirm),
              tone: 'allow'
            }}
            tone="danger"
            send={send}
            onPick={() => onPick(ACTION_PILL_ACCESS_GRANT)}
          />
        ) : (
          <ChoiceButton
            choice={{
              id: 'review',
              label: t('bots.accessRequest.reviewButton', BOT_ACCESS_COPY.review),
              tone: 'allow'
            }}
            send={send}
            onPick={() => setReviewing(true)}
          />
        )}
        <ChoiceButton choice={decline} send={send} onPick={() => onPick(decline.id)} />
      </div>
    </div>
  )
}

/** A prompt only Orca's own view can answer: what is known of it. */
export function OpenOnly({
  text,
  expired
}: {
  text?: string
  expired: boolean
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="orca-action-pill-rise flex flex-col gap-2">
      {text ? (
        <pre className="scrollbar-sleek max-h-48 overflow-auto rounded-md bg-foreground/5 px-2.5 py-2 font-mono text-[11.5px] leading-snug whitespace-pre-wrap break-words">
          {text}
        </pre>
      ) : null}
      <p className="text-muted-foreground">
        {expired
          ? t(
              'actionPill.expired.text',
              "Orca can't tell whether this still waits. Clear it, or open it in Orca to check."
            )
          : t('actionPill.openOnly', 'Answer this one in Orca.')}
      </p>
    </div>
  )
}
