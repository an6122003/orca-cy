import './action-pill.css'
import { useCallback, useEffect } from 'react'
import { BellDot } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { usePrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import type { ActionPillApi } from '../../../../preload/api/window-ui/action-pill-api'
import { PANEL_RADIUS, pillShapeRect, type PillStage } from './action-pill-motion'
import { ActionPillPanel } from './ActionPillPanel'
import { useElementHeight } from './use-element-height'
import { usePillDrag } from './use-pill-drag'
import { usePillShapeReport } from './use-pill-shape-report'
import { usePillStage } from './use-pill-stage'

/** The pill window's whole page: one shape that grows out of the screen edge as a count-only pill and
 *  morphs into the panel once the person opens it. Clicks off the shape go to what is under it. */
export function ActionPillRoot(): React.JSX.Element | null {
  const api = window.api.actionPill
  const stage = usePillStage(api)
  const reduced = usePrefersReducedMotion()
  const [sheetRef, sheetHeight] = useElementHeight()
  const open = stage.phase === 'panel'
  const layout = stage.layout
  const rect = layout && pillShapeRect(layout, stage.phase, sheetHeight, reduced)
  usePillShapeReport(
    api,
    layout && rect && stage.phase !== 'hidden' ? { layoutId: layout.id, ...rect } : null
  )

  useEffect(() => {
    if (!api || !open) {
      return
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        void api.collapse()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [api, open])

  if (!api || !layout || !rect) {
    return null
  }
  const frame = {
    left: rect.x,
    top: rect.y,
    width: rect.width,
    height: rect.height,
    borderRadius: open ? PANEL_RADIUS : layout.pill.height / 2
  }
  return (
    // Where the frame fits the open panel (Linux), a press beside it closes it like one outside.
    <div
      className="fixed inset-0 overflow-hidden"
      onMouseDown={(event) => {
        if (open && event.target === event.currentTarget) {
          void api.collapse()
        }
      }}
    >
      {stage.pulse > 0 ? (
        <span
          key={stage.pulse}
          aria-hidden
          className="orca-action-pill-pulse pointer-events-none absolute"
          style={frame}
        />
      ) : null}
      <div
        data-instant={stage.instant || undefined}
        className="orca-action-pill-shape absolute overflow-hidden border border-(--notice-border) bg-(--notice-surface) text-popover-foreground shadow-floating"
        style={{ ...frame, opacity: stage.phase === 'hidden' ? 0 : 1 }}
      >
        <PillFace api={api} stage={stage} width={layout.pill.width} />
        {stage.sheet ? (
          <div
            key={stage.opened}
            ref={sheetRef}
            inert={!open}
            data-open={open || undefined}
            className="orca-action-pill-sheet absolute left-0 flex flex-col"
            style={{
              width: layout.panel.width,
              maxHeight: layout.panel.maxHeight,
              opacity: open ? 1 : 0,
              ...(layout.panel.grows === 'down' ? { top: 0 } : { bottom: 0 })
            }}
          >
            <ActionPillPanel api={api} count={stage.count} />
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** The collapsed pill: a count and nothing else. Drawn at full width from the shape's centre, so it is
 *  revealed as the shape grows out of the edge, and fades as the shape becomes the panel. */
function PillFace({
  api,
  stage,
  width
}: {
  api: ActionPillApi
  stage: PillStage
  width: number
}): React.JSX.Element {
  const t = useTranslate()
  const expand = useCallback(() => {
    void api.expand()
  }, [api])
  const drag = usePillDrag(api, expand)
  const shown = stage.phase === 'pill'
  const label =
    stage.count === 1
      ? t('actionPill.collapsed.one', 'Action needed')
      : t('actionPill.collapsed.many', '{{count}} actions waiting', { count: stage.count })
  return (
    <button
      type="button"
      {...drag}
      inert={!shown}
      aria-label={label}
      aria-expanded={false}
      className="orca-action-pill-face absolute inset-y-0 left-1/2 flex -translate-x-1/2 cursor-default items-center gap-2 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
      style={{ width, opacity: stage.phase === 'panel' ? 0 : 1 }}
    >
      <BellDot className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1 truncate text-left">
        {t('actionPill.collapsed.label', 'Needs you')}
      </span>
      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">
        <RollingCount value={stage.count} from={stage.previousCount} />
      </span>
    </button>
  )
}

/** The count rolls up as more waits and down as things are answered. */
function RollingCount({ value, from }: { value: number; from: number }): React.JSX.Element {
  const rolling = value !== from
  const up = value > from
  return (
    <span className="inline-grid overflow-hidden">
      {rolling ? (
        <span
          key={`${from}:${value}`}
          aria-hidden
          className={cn(
            'col-start-1 row-start-1',
            up ? 'orca-action-pill-roll-out-up' : 'orca-action-pill-roll-out-down'
          )}
        >
          {from}
        </span>
      ) : null}
      <span
        key={value}
        className={cn(
          'col-start-1 row-start-1',
          rolling && (up ? 'orca-action-pill-roll-in-up' : 'orca-action-pill-roll-in-down')
        )}
      >
        {value}
      </span>
    </span>
  )
}
