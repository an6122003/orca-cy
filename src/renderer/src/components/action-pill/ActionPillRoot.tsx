import { useCallback, useEffect, useState } from 'react'
import { BellDot } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { ActionPillApi } from '../../../../preload/api/window-ui/action-pill-api'
import type { ActionPillState } from '../../../../shared/action-pill/action-pill-types'
import { ActionPillPanel } from './ActionPillPanel'
import { usePillDrag } from './use-pill-drag'

const HIDDEN: ActionPillState = { count: 0, expanded: false }

/** The pill window's whole page: a count-only pill, or the panel once the person opens it. */
export function ActionPillRoot(): React.JSX.Element | null {
  const api = window.api.actionPill
  const [state, setState] = useState<ActionPillState>(HIDDEN)

  useEffect(() => {
    if (!api) {
      return
    }
    let disposed = false
    const off = api.onState((next) => setState(next))
    void api
      .getState()
      .then((next) => {
        if (!disposed) {
          setState(next)
        }
      })
      .catch(() => undefined)
    return () => {
      disposed = true
      off()
    }
  }, [api])

  if (!api || state.count === 0) {
    return null
  }
  return state.expanded ? (
    <ActionPillPanel api={api} count={state.count} />
  ) : (
    <CollapsedPill api={api} count={state.count} />
  )
}

function CollapsedPill({ api, count }: { api: ActionPillApi; count: number }): React.JSX.Element {
  const t = useTranslate()
  const expand = useCallback(() => {
    void api.expand()
  }, [api])
  const drag = usePillDrag(api, expand)
  const label =
    count === 1
      ? t('actionPill.collapsed.one', 'Action needed')
      : t('actionPill.collapsed.many', '{{count}} actions waiting', { count })
  return (
    <button
      type="button"
      {...drag}
      aria-label={label}
      className="flex h-full w-full cursor-default items-center justify-center gap-2 rounded-full border border-(--notice-border) bg-(--notice-surface) px-3 text-[13px] font-medium text-popover-foreground select-none"
    >
      <BellDot className="size-4 shrink-0" aria-hidden />
      <span className="truncate">{label}</span>
    </button>
  )
}
