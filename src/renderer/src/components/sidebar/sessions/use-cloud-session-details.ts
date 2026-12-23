// What claude.ai reports about each cloud session (model, effort, context, repository), for its
// sidebar row. Read through the account's Orca browser profile once it was signed in for a chat;
// rows show nothing extra until then.

import { useCallback, useEffect, useState } from 'react'
import { translate } from '@/i18n/i18n'
import { unlistedModelLabel } from '../../../../../shared/agent-session/options/model-catalog/model-id-label'
import type { ClaudeRemoteSessionDetails } from '../../../../../shared/claude-remote/claude-remote-session-types'
import {
  existingClaudeArtifactBrowserProfile,
  type ClaudeArtifactAccount
} from '../../native-chat/tools/artifacts/claude-artifact-browser'
import { cloudTitleMatches } from './sidebar-cloud-sessions'

/** The details of the row with this title, read again whenever `listed` changes. */
export function useCloudSessionDetails(
  accountKey: ClaudeArtifactAccount['key'],
  listed: unknown
): (title: string) => ClaudeRemoteSessionDetails | null {
  const [details, setDetails] = useState<readonly ClaudeRemoteSessionDetails[]>([])
  useEffect(() => {
    const api = window.api?.sessionLinks
    if (!api || !listed) {
      return
    }
    let live = true
    void existingClaudeArtifactBrowserProfile(accountKey)
      .then((profile) =>
        profile ? api.remoteClaudeSessionDetails({ partition: profile.partition }) : null
      )
      .then((list) => {
        if (live && list) {
          setDetails(list)
        }
      })
      // Details only add to a row; the row stands without them.
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [accountKey, listed])
  return useCallback(
    (title: string) => details.find((entry) => cloudTitleMatches(entry.title, title)) ?? null,
    [details]
  )
}

function tokens(count: number): string {
  return count >= 1000 ? `${Math.round(count / 1000)}k` : String(count)
}

function percent(context: { used: number; max: number }): number {
  return Math.min(100, Math.round((context.used / context.max) * 100))
}

/** The project a cloud session works in, as claude.ai's own list names it: its repository. */
export function cloudProjectName(
  details: Pick<ClaudeRemoteSessionDetails, 'repository'>
): string | null {
  return details.repository?.split('/').at(-1) ?? null
}

/** The row's hover line: its model and how full its context is. */
export function cloudDetailSummary(details: ClaudeRemoteSessionDetails): string | null {
  const parts = [
    details.model ? unlistedModelLabel('claude', details.model) : null,
    details.context ? `${percent(details.context)}%` : null
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}

/** The row's tooltip lines about what it runs and where. */
export function cloudDetailLines(details: ClaudeRemoteSessionDetails): string[] {
  const model = details.model ? unlistedModelLabel('claude', details.model) : null
  const lines: (string | null)[] = [
    model && details.effort
      ? translate('sidebar.sessions.cloudDetailModelEffort', '{{model}} · {{effort}} effort', {
          model,
          effort: details.effort
        })
      : model,
    details.context
      ? translate(
          'sidebar.sessions.cloudDetailContext',
          'Context: {{used}} of {{max}} tokens ({{percent}}%)',
          {
            used: tokens(details.context.used),
            max: tokens(details.context.max),
            percent: percent(details.context)
          }
        )
      : null,
    [details.repository, details.branch].filter(Boolean).join(' · ') || null,
    [
      details.connected
        ? translate('sidebar.sessions.cloudDetailConnected', 'Its computer is connected')
        : translate('sidebar.sessions.cloudDetailOffline', 'Its computer is not connected'),
      details.claudeCodeVersion
        ? translate('sidebar.sessions.cloudDetailVersion', 'Claude Code {{version}}', {
            version: details.claudeCodeVersion
          })
        : null
    ]
      .filter(Boolean)
      .join(' · ')
  ]
  return lines.filter((line): line is string => !!line)
}
