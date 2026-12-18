import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import type { ActionPillItem } from '../../../../shared/action-pill/action-pill-types'
import { WaitTime, WhoFace, itemTitle, whoParts } from './ActionPillWho'

type ListProps = {
  rows: readonly ActionPillItem[] | null
  /** A row just answered: it slides away, then the rows under it close up. */
  leavingId: string | null
  onLeft: () => void
  onPick: (item: ActionPillItem) => void
}

/** What waits, one row each: who asks, what about, where, and for how long. */
export function ActionPillList({ rows, leavingId, onLeft, onPick }: ListProps): React.JSX.Element {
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
            <div className="min-h-0 overflow-hidden">
              <button
                type="button"
                disabled={leaving}
                onClick={() => onPick(item)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left outline-none transition-[background-color,transform] duration-150 hover:bg-foreground/6 focus-visible:bg-foreground/6 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset active:scale-[0.985] motion-reduce:active:scale-100"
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
                <WaitTime since={item.since} />
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
