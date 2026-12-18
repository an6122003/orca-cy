import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useNow } from '@/lib/window-activity/use-now'
import { recomputeOn } from '@/lib/recompute-on'
import { sessionAgeLabel } from './sidebar-session-age'

/** When a session last ran, small and grey at its row's end, as cloud rows show theirs. */
export function SidebarSessionAge({ updatedMs }: { updatedMs: number }): React.JSX.Element | null {
  const t = useTranslate()
  // Rows are memoized, so the label ages on the shared minute tick rather than on parent renders.
  const now = useNow(60_000)
  if (!Number.isFinite(updatedMs)) {
    return null
  }
  return (
    <time
      dateTime={new Date(updatedMs).toISOString()}
      className="text-[11px] leading-none text-muted-foreground tabular-nums"
    >
      {recomputeOn([now], () => sessionAgeLabel(updatedMs, now, t))}
    </time>
  )
}
