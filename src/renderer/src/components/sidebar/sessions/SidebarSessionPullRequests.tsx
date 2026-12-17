import React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { ReviewIcon } from '@/components/github/review-status-icon'
import type { ClaudeDesktopPullRequest } from '../../../../../shared/claude-desktop/claude-desktop-session-types'

/** The pull request a session's badge stands for: its newest open one, else its newest. */
export function featuredPullRequest(
  pullRequests: readonly ClaudeDesktopPullRequest[]
): ClaudeDesktopPullRequest | null {
  const open = pullRequests.filter((pr) => pr.state === 'open')
  return open.at(-1) ?? pullRequests.at(-1) ?? null
}

/** Claude Desktop's PR badge: the state icon, with how many PRs the session has when it has several.
 *  A click opens the featured PR the way Orca opens web links. */
export function SidebarSessionPullRequests({
  pullRequests
}: {
  pullRequests: readonly ClaudeDesktopPullRequest[]
}): React.JSX.Element | null {
  const t = useTranslate()
  const pr = featuredPullRequest(pullRequests)
  if (!pr) {
    return null
  }
  const several = pullRequests.length > 1
  const label = several
    ? t('sidebar.sessions.pullRequests', '{{count}} pull requests; open #{{number}} ({{state}})', {
        count: pullRequests.length,
        number: pr.number,
        state: pr.state
      })
    : t('sidebar.sessions.pullRequest', 'Open pull request #{{number}} ({{state}})', {
        number: pr.number,
        state: pr.state
      })
  const url = pr.url
  return (
    <button
      type="button"
      data-sidebar-session-prs={pr.state}
      aria-label={label}
      title={label}
      disabled={!url}
      onClick={(event) => {
        if (url) {
          openAppHttpLink(url, { event })
        }
      }}
      className="flex shrink-0 items-center gap-0.5 rounded px-0.5 text-[11px] tabular-nums text-muted-foreground hover:text-foreground disabled:cursor-default"
    >
      <ReviewIcon
        review={{ state: pr.state }}
        className="size-3.5"
        showChecks={false}
        aria-hidden
      />
      {several ? <span>{pullRequests.length}</span> : null}
    </button>
  )
}
