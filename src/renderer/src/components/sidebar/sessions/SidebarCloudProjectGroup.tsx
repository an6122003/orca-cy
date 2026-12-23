import React, { useState } from 'react'
import { ChevronDown, Monitor } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'

/** A project's cloud sessions under its name, as Claude's own list shows them; the name folds
 *  them away. */
export function SidebarCloudProjectGroup({
  label,
  repository,
  onComputer,
  children
}: {
  /** Null for the sessions claude.ai names no project for. */
  label: string | null
  repository: string | null
  /** Its sessions run on someone's computer, not in Anthropic's cloud. */
  onComputer: boolean
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(true)
  return (
    <div className="mt-2 first:mt-0">
      <button
        type="button"
        aria-expanded={open}
        title={repository ?? undefined}
        onClick={() => setOpen(!open)}
        className="flex h-7 w-full min-w-0 items-center gap-1.5 rounded-md px-2 text-left text-[13px] text-muted-foreground hover:text-foreground"
      >
        <span className="min-w-0 truncate">
          {label ?? t('sidebar.sessions.cloudNoProject', 'No project')}
        </span>
        {onComputer ? (
          <span
            role="img"
            aria-label={t('sidebar.sessions.cloudOnComputer', 'Runs on a computer')}
            className="flex shrink-0"
          >
            <Monitor aria-hidden className="size-3.5" />
          </span>
        ) : null}
        <ChevronDown
          aria-hidden
          className={cn('size-3.5 shrink-0 transition-transform', !open && '-rotate-90')}
        />
      </button>
      {open ? children : null}
    </div>
  )
}
