import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, BellDot, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import type { ActionPillApi } from '../../../../preload/api/window-ui/action-pill-api'
import type { ActionPillItem } from '../../../../shared/action-pill/action-pill-types'
import { withLeavingRow } from './action-pill-motion'
import { slidePageOut, type PageDirection } from './action-pill-feedback'
import { ActionPillDetailView } from './ActionPillDetailView'
import { ActionPillList } from './ActionPillList'

// Main may list an answered item a moment longer while it catches up; it stays hidden meanwhile.
const ANSWERED_HIDE_MS = 4000

type Page = { item: ActionPillItem | null; direction: PageDirection | null }

function without(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(ids)
  next.delete(id)
  return next
}

/** The opened pill: what waits, then the picked item, sliding sideways between the two. */
export function ActionPillPanel({
  api,
  count
}: {
  api: ActionPillApi
  count: number
}): React.JSX.Element {
  const t = useTranslate()
  const [items, setItems] = useState<ActionPillItem[] | null>(null)
  const [page, setPage] = useState<Page>({ item: null, direction: null })
  const [answered, setAnswered] = useState<ReadonlySet<string>>(() => new Set())
  const [leaving, setLeaving] = useState<{ item: ActionPillItem; index: number } | null>(null)
  const [reads, setReads] = useState(0)
  const pageRef = useRef<HTMLDivElement>(null)
  const ghostRef = useRef<HTMLDivElement>(null)
  const listedOnce = useRef(false)
  const hideTimers = useRef(new Set<ReturnType<typeof setTimeout>>())

  useEffect(() => {
    let disposed = false
    void api.list().then(
      (next) => {
        if (disposed) {
          return
        }
        setItems(next)
        // With one thing waiting, the click on the pill already chose it.
        const [only] = next
        if (!listedOnce.current && next.length === 1 && only) {
          setPage({ item: only, direction: null })
        }
        listedOnce.current = true
      },
      () => {
        if (!disposed) {
          setItems([])
        }
      }
    )
    return () => {
      disposed = true
    }
  }, [api, count, reads])

  useEffect(() => {
    const timers = hideTimers.current
    return () => timers.forEach(clearTimeout)
  }, [])

  const visible = (items ?? []).filter((item) => !answered.has(item.id))
  const rows = items === null ? null : withLeavingRow(visible, leaving)

  const go = (item: ActionPillItem | null, direction: PageDirection): void => {
    slidePageOut(pageRef.current, ghostRef.current, direction)
    setPage({ item, direction })
  }

  /** Answered or dismissed: it leaves the list, and the pill folds when it was the last. */
  const finish = (item: ActionPillItem, from: 'list' | 'detail'): void => {
    const timer = setTimeout(() => {
      hideTimers.current.delete(timer)
      setAnswered((current) => without(current, item.id))
    }, ANSWERED_HIDE_MS)
    hideTimers.current.add(timer)
    setAnswered((current) => new Set(current).add(item.id))
    const index = visible.findIndex((other) => other.id === item.id)
    if (visible.every((other) => other.id === item.id)) {
      void api.collapse()
      return
    }
    setLeaving(index === -1 ? null : { item, index })
    if (from === 'detail') {
      go(null, 'back')
    }
  }

  const title =
    count === 1
      ? t('actionPill.collapsed.one', 'Action needed')
      : t('actionPill.collapsed.many', '{{count}} actions waiting', { count })
  return (
    <>
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-(--notice-border) pr-1.5 pl-2">
        {page.item && visible.length > 1 ? (
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={t('actionPill.back', 'Back')}
            onClick={() => go(null, 'back')}
          >
            <ArrowLeft />
          </Button>
        ) : (
          <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">
            <BellDot className="size-4" aria-hidden />
          </span>
        )}
        <span className="min-w-0 flex-1 truncate pl-1 text-[13px] font-semibold">{title}</span>
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={t('actionPill.close', 'Close')}
          onClick={() => void api.collapse()}
        >
          <X />
        </Button>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <div
          key={page.item?.id ?? 'list'}
          ref={pageRef}
          className={cn(
            'scrollbar-sleek min-h-0 flex-1 overflow-y-auto',
            page.direction === 'forward' && 'orca-action-pill-page-in-forward',
            page.direction === 'back' && 'orca-action-pill-page-in-back'
          )}
        >
          {page.item ? (
            <ActionPillDetailView
              api={api}
              item={page.item}
              onAnswered={(item) => finish(item, 'detail')}
            />
          ) : (
            <ActionPillList
              rows={rows}
              leavingId={leaving?.item.id ?? null}
              onLeft={() => setLeaving(null)}
              onPick={(item) => go(item, 'forward')}
              onDismiss={(item) => api.dismiss({ id: item.id })}
              onDismissed={(item) => finish(item, 'list')}
              onKept={() => setReads((current) => current + 1)}
            />
          )}
        </div>
        <div ref={ghostRef} aria-hidden className="pointer-events-none absolute inset-0" />
      </div>
    </>
  )
}
