import { useEffect, useEffectEvent, useState } from 'react'
import { Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { cn } from '@/lib/class-names'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type {
  ActionPillAnswerResult,
  ActionPillDismissKind,
  ActionPillItem
} from '../../../../shared/action-pill/action-pill-types'
import { shake } from './action-pill-feedback'
import { SendFeedback, isBusy, type SendState } from './ActionPillChoices'

/** The detail page's send target for its dismiss action. */
export const DISMISS_TARGET = 'action-pill:dismiss'

// Long enough to see the check before the row slides away.
const DONE_HOLD_MS = 650

const REFUSED: ActionPillAnswerResult = { ok: false }

/** Named by what it does, as Orca's own view of the item names it. */
export function dismissLabel(t: Translate, kind: ActionPillDismissKind): string {
  switch (kind) {
    case 'cancel-request':
      return t('actionPill.dismiss.cancelRequest', 'Cancel request')
    case 'skip':
      return t('actionPill.dismiss.skip', 'Skip')
    case 'cancel-item':
      return t('actionPill.dismiss.cancelItem', 'Cancel item')
    case 'decline':
      return t('actionPill.dismiss.decline', 'Decline')
    case 'dismiss':
      return t('actionPill.dismiss.dismiss', 'Dismiss')
    case 'clear':
      return t('actionPill.dismiss.clear', 'Clear')
  }
}

type RowDismissProps = {
  item: ActionPillItem
  /** The row slides away; a check it showed stays, anything else hides. */
  leaving: boolean
  onDismiss: (item: ActionPillItem) => Promise<ActionPillAnswerResult>
  /** Once its check has shown: the row leaves. */
  onDismissed: (item: ActionPillItem) => void
  /** It still waits, as it was or changed: the list is read again. */
  onKept: () => void
}

/** A list row's quiet way out: shown on hover or focus, a spinner while it goes, then a check. */
export function RowDismissButton({
  item,
  leaving,
  onDismiss,
  onDismissed,
  onKept
}: RowDismissProps): React.JSX.Element {
  const t = useTranslate()
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const dismissed = useEffectEvent(() => onDismissed(item))

  useEffect(() => {
    if (state !== 'done') {
      return
    }
    const timer = setTimeout(() => dismissed(), DONE_HOLD_MS)
    return () => clearTimeout(timer)
  }, [state])

  const press = async (row: HTMLElement | null): Promise<void> => {
    if (state !== 'idle') {
      return
    }
    setState('sending')
    const result = await onDismiss(item).catch(() => REFUSED)
    if (result.ok) {
      setState('done')
      return
    }
    setState('idle')
    if (!result.changed) {
      shake(row)
    }
    onKept()
  }

  const label = dismissLabel(t, item.dismiss)
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={leaving || state !== 'idle'}
      data-dismissing={state === 'idle' ? undefined : ''}
      onClick={(event) => void press(event.currentTarget.closest('li'))}
      className={cn(
        'absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground outline-none transition-[opacity,background-color,color] duration-150 hover:bg-foreground/8 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50',
        state !== 'idle' && 'opacity-100',
        state === 'idle' &&
          (leaving
            ? 'opacity-0'
            : 'opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100')
      )}
    >
      {state === 'sending' ? <LoadingSpinner className="size-3.5" /> : null}
      {state === 'done' ? (
        <Check className="orca-action-pill-pop size-3.5" strokeWidth={3} aria-hidden />
      ) : null}
      {state === 'idle' ? <X className="size-3.5" aria-hidden /> : null}
    </button>
  )
}

/** The detail page's quiet way out, beside Open in Orca and never among the answers. */
export function DetailDismissButton({
  kind,
  send,
  onPress
}: {
  kind: ActionPillDismissKind
  send: SendState
  onPress: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const sending = send.status === 'sending' && send.target === DISMISS_TARGET
  return (
    <Button
      variant="link-muted"
      size="xs"
      className="-mr-2"
      disabled={isBusy(send)}
      onClick={onPress}
    >
      <SendFeedback send={send} target={DISMISS_TARGET} done={t('actionPill.dismissed', 'Done')}>
        {sending ? null : <X aria-hidden />}
        {dismissLabel(t, kind)}
      </SendFeedback>
    </Button>
  )
}
