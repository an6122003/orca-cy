import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import type {
  ActionPillAnswerResult,
  ActionPillItem
} from '../../../../shared/action-pill/action-pill-types'
import { RowDismissButton } from './ActionPillDismiss'
import { WaitTime, WhoFace, itemTitle, whoParts } from './ActionPillWho'

type ListProps = {
  rows: readonly ActionPillItem[] | null
  /** A row just answered: it slides away, then the rows under it close up. */
  leavingId: string | null
  onLeft: () => void
  onPick: (item: ActionPillItem) => void
  onDismiss: (item: ActionPillItem) => Promise<ActionPillAnswerResult>
  onDismissed: (item: ActionPillItem) => void
  onKept: () => void
}

/** Orca can't confirm the item still waits; it stays until cleared or it changes. */
export function ExpiredTag(): React.JSX.Element {
  const t = useTranslate()
  return (
    <span className="shrink-0 rounded-full bg-foreground/8 px-1.5 text-2xs leading-4 font-medium text-muted-foreground">
      {t('actionPill.expired.tag', 'Expired')}
    </span>
  )
}

/** What waits, one row each: who asks, what about, where, and for how long. */
export function ActionPillList({
  rows,
  leavingId,
  onLeft,
  onPick,
  onDismiss,
  onDismissed,
  onKept
}: ListProps): React.JSX.Element {
  const t = useTranslate()
  if (rows === null || rows.length === 0) {
    return (
      <p className="orca-action-pill-rise px-3.5 py-3 text-[13px] text-muted-foreground">
        {rows === null
          ? t('actionPill.loading', 'Loading…')
          : t('actionPill.empty', 'Nothing is waiting any more.')}
      </p>
    )
  }
  return (
    <ul className="flex flex-col p-1.5">
      {rows.map((item) => {
        const leaving = item.id === leavingId
        const parts = whoParts(t, item)
        return (
          <li
            key={item.id}
            className={cn('grid grid-rows-[1fr]', leaving && 'orca-action-pill-row-leave')}
            onAnimationEnd={(event) => {
              if (leaving && event.target === event.currentTarget) {
                onLeft()
              }
            }}
          >
            <div className="group/row relative min-h-0 overflow-hidden rounded-lg transition-colors duration-150 focus-within:bg-foreground/6 hover:bg-foreground/6">
              <button
                type="button"
                disabled={leaving}
                onClick={() => onPick(item)}
                className="flex w-full items-center gap-2.5 rounded-lg py-2 pr-8 pl-2 text-left outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset active:scale-[0.985] motion-reduce:active:scale-100"
              >
                <WhoFace item={item} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">
                    {itemTitle(t, item)}
                  </span>
                  {parts.length > 0 ? (
                    <span className="block truncate text-xs text-muted-foreground">
                      {parts.join(' · ')}
                    </span>
                  ) : null}
                </span>
                {item.expired ? <ExpiredTag /> : null}
                <WaitTime since={item.since} />
              </button>
              <ChevronRight
                className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted-foreground transition-opacity duration-150 group-focus-within/row:opacity-0 group-hover/row:opacity-0 group-has-[[data-dismissing]]/row:opacity-0"
                aria-hidden
              />
              <RowDismissButton
                item={item}
                leaving={leaving}
                onDismiss={onDismiss}
                onDismissed={onDismissed}
                onKept={onKept}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
