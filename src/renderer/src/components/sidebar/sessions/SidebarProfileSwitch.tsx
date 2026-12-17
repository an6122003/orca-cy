import React from 'react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { ALL_PROFILES, shortProfileLabels } from './sidebar-profile-filter'

/** All, or one Claude Desktop profile's sessions; shown only with several profiles. */
export function SidebarProfileSwitch({
  profiles,
  value,
  onChange
}: {
  profiles: readonly { id: string; label: string }[]
  value: string
  onChange: (value: string) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  if (profiles.length < 2) {
    return null
  }
  const short = shortProfileLabels(profiles.map((profile) => profile.label))
  const options = [
    { id: ALL_PROFILES, label: t('sidebar.sessions.allProfiles', 'All'), full: null },
    ...profiles.map((profile, index) => ({
      id: profile.id,
      label: short[index] ?? profile.label,
      full: profile.label
    }))
  ]
  return (
    <div
      role="radiogroup"
      aria-label={t('sidebar.sessions.profileSwitch', 'Claude profile')}
      // Stays on top while the list scrolls; any number of profiles scrolls sideways, never cut.
      className="sticky top-0 z-10 -mx-2 bg-worktree-sidebar px-2 pt-0.5 pb-2"
    >
      <div className="flex h-7 items-stretch gap-0.5 overflow-x-auto rounded-lg bg-worktree-sidebar-foreground/8 p-0.5 text-[12px] scrollbar-none">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={value === option.id}
            onClick={() => onChange(option.id)}
            title={option.full ?? undefined}
            className={cn(
              'min-w-fit flex-1 basis-0 shrink-0 whitespace-nowrap rounded-md px-2.5 transition-colors',
              value === option.id
                ? 'bg-worktree-sidebar-accent font-medium text-foreground'
                : 'text-muted-foreground hover:bg-worktree-sidebar-accent/35 hover:text-foreground'
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}
