import { Check } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import type {
  ActionPillChoice,
  ActionPillTone
} from '../../../../shared/action-pill/action-pill-types'

/** Where an answer stands, and which control sent it. `gone`: the prompt had already closed, which
 *  counts as done; `changed`: it still waits but not as shown, so the page reads it again. */
export type SendState =
  | { status: 'idle' }
  | { status: 'failed' | 'changed' | 'sending'; target: string }
  | { status: 'sent'; target: string; gone?: true }

/** `danger` is a grant that lets someone act as the person, filled red as Orca's own confirm is. */
export type ChoiceTone = ActionPillTone | 'danger'

export function isBusy(send: SendState): boolean {
  return send.status === 'sending' || send.status === 'sent'
}

function pressed(send: SendState, target: string): boolean {
  return isBusy(send) && 'target' in send && send.target === target
}

// Every answer control presses in a little; under reduced motion it only changes colour.
const PRESSABLE =
  'outline-none transition-[transform,background-color,color,opacity] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.97] motion-reduce:active:scale-100 disabled:pointer-events-none'

/** The control's words; a spinner beside them while it sends, then a check and `done` ("Sent"). */
export function SendFeedback({
  send,
  target,
  done,
  children
}: {
  send: SendState
  target: string
  done?: string
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  if (send.status === 'sent' && send.target === target) {
    return (
      <span className="orca-action-pill-pop inline-flex items-center gap-1.5">
        <Check className="size-3.5" strokeWidth={3} aria-hidden />
        {send.gone
          ? t('actionPill.gone', 'Already closed')
          : (done ?? t('actionPill.sent', 'Sent'))}
      </span>
    )
  }
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      {send.status === 'sending' && send.target === target ? (
        <LoadingSpinner className="size-3.5" />
      ) : null}
      {children}
    </span>
  )
}

function RecommendedBadge(): React.JSX.Element {
  const t = useTranslate()
  return (
    <span className="rounded-full bg-status-success/16 px-1.5 text-2xs leading-4 font-semibold whitespace-nowrap text-status-success">
      {t('components.native-chat.question.recommended', 'Recommended')}
    </span>
  )
}

/** One answer to an approval or access request; its tone says what it does. */
export function ChoiceButton({
  choice,
  tone: toneOverride,
  send,
  onPick
}: {
  choice: Pick<ActionPillChoice, 'id' | 'label' | 'description' | 'tone'>
  tone?: ChoiceTone
  send: SendState
  onPick: () => void
}): React.JSX.Element {
  const busy = isBusy(send)
  const tone = toneOverride ?? choice.tone
  return (
    <button
      type="button"
      disabled={busy}
      title={choice.description}
      onClick={onPick}
      className={cn(
        PRESSABLE,
        'inline-flex min-h-8 max-w-full items-center justify-center rounded-md px-3 py-1 text-[13px] font-medium',
        busy && !pressed(send, choice.id) && 'opacity-45',
        tone === 'allow' && 'bg-primary text-primary-foreground hover:bg-primary/90',
        tone === 'danger' &&
          'bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive/60',
        tone === 'deny' &&
          'bg-destructive/10 text-destructive ring-1 ring-destructive/25 ring-inset hover:bg-destructive/16',
        tone === 'recommended' &&
          'bg-status-success/6 text-foreground ring-1 ring-status-success/50 ring-inset hover:bg-status-success/12',
        tone === 'neutral' && 'bg-foreground/6 text-foreground hover:bg-foreground/10'
      )}
    >
      <SendFeedback send={send} target={choice.id}>
        <span className="min-w-0 break-words">{choice.label}</span>
        {tone === 'recommended' ? <RecommendedBadge /> : null}
      </SendFeedback>
    </button>
  )
}

/** One choice of a question: its words, what it means, and the agent's preview once picked. */
export function OptionTile({
  choice,
  index,
  multi,
  selected,
  send,
  onPick
}: {
  choice: ActionPillChoice
  index: number
  multi: boolean
  selected: boolean
  send: SendState
  onPick: () => void
}): React.JSX.Element {
  const busy = isBusy(send)
  const mine = pressed(send, choice.id)
  return (
    <div
      className={cn(
        'rounded-[10px] transition-[background-color,box-shadow,opacity] duration-150',
        busy && !mine && 'opacity-45',
        selected || mine
          ? 'bg-accent text-accent-foreground ring-[1.5px] ring-foreground/45 ring-inset'
          : 'bg-foreground/5 has-[>button:hover]:bg-foreground/8',
        !selected &&
          !mine &&
          choice.tone === 'recommended' &&
          'ring-1 ring-status-success/45 ring-inset'
      )}
    >
      <button
        type="button"
        disabled={busy}
        aria-pressed={selected}
        onClick={onPick}
        className={cn(
          PRESSABLE,
          'flex w-full items-start gap-2.5 rounded-[10px] px-2.5 py-2 text-left active:scale-[0.985]'
        )}
      >
        <span
          className={cn(
            'mt-px flex size-5 shrink-0 items-center justify-center text-[11px] font-semibold',
            multi ? 'rounded-[5px]' : 'rounded-md',
            selected || mine
              ? 'bg-primary text-primary-foreground'
              : 'bg-(--notice-surface) ring-1 ring-border ring-inset'
          )}
        >
          {selected || mine ? <Check className="size-3" strokeWidth={3} aria-hidden /> : null}
          {!selected && !mine && !multi ? index + 1 : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] font-medium break-words">
            {choice.label}
            {choice.tone === 'recommended' ? <RecommendedBadge /> : null}
          </span>
          {choice.description ? (
            <span className="mt-px block text-xs leading-snug whitespace-pre-wrap break-words text-muted-foreground">
              {choice.description}
            </span>
          ) : null}
        </span>
        {mine ? (
          <span className="mt-0.5 shrink-0 text-xs font-medium">
            <SendFeedback send={send} target={choice.id}>
              {null}
            </SendFeedback>
          </span>
        ) : null}
      </button>
      {choice.preview && selected ? (
        <pre className="scrollbar-sleek mx-2.5 mb-2 max-h-40 overflow-auto rounded-md bg-foreground/5 px-2 py-1.5 font-mono text-[11px] leading-snug whitespace-pre">
          {choice.preview}
        </pre>
      ) : null}
    </div>
  )
}

/** Sends a form of answers; faded until it has something to send. */
export function SubmitButton({
  ready,
  send,
  target,
  onSubmit
}: {
  ready: boolean
  send: SendState
  target: string
  onSubmit: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const mine = pressed(send, target)
  return (
    <button
      type="button"
      disabled={!ready || isBusy(send)}
      onClick={onSubmit}
      className={cn(
        PRESSABLE,
        'inline-flex min-h-8 items-center justify-center self-end rounded-md bg-primary px-3.5 py-1 text-[13px] font-medium text-primary-foreground hover:bg-primary/90',
        !ready && !mine && 'opacity-45'
      )}
    >
      <SendFeedback send={send} target={target}>
        {t('actionPill.reply.send', 'Send')}
      </SendFeedback>
    </button>
  )
}
