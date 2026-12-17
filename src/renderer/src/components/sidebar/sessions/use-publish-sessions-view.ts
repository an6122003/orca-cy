// Keeps what the Sessions list shows ready for a phone's Sessions view, and starts answering phones.

import { useEffect } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { AiVaultResumeInChatEligibility } from '../../right-sidebar/ai-vault/session-actions/ai-vault-session-resume-in-chat'
import type { SidebarSessionInfo } from './sidebar-session-info'
import type { SidebarSessionsGroup } from './sidebar-sessions-groups'
import type { CloudRowState } from './use-cloud-row-state'
import { installSessionsViewRequests, publishSessionsView } from './sessions-view-requests'
import type { SessionsViewGroupLook } from './sessions-view-group-look'

export function usePublishSessionsView(input: {
  groups: readonly SidebarSessionsGroup[]
  describe: (session: AiVaultSession) => SidebarSessionInfo
  resumeInChat: (session: AiVaultSession) => AiVaultResumeInChatEligibility
  profiles: readonly { id: string; label: string }[]
  rowState: (profileId: string, title: string) => CloudRowState
  activeWorktreeId: string | null
  groupLook: (group: SidebarSessionsGroup) => SessionsViewGroupLook
}): void {
  const t = useTranslate()
  const { groups, describe, resumeInChat, profiles, rowState, activeWorktreeId, groupLook } = input
  useEffect(() => {
    installSessionsViewRequests()
  }, [])
  useEffect(() => {
    publishSessionsView({
      list: {
        groups,
        sources: {
          describe,
          resumeInChat,
          untitled: t('sidebar.sessions.untitled', 'Untitled session'),
          noFolder: t('sidebar.sessions.noFolder', 'No folder'),
          groupLook
        },
        at: Date.now()
      },
      profiles,
      rowState,
      activeWorktreeId
    })
  }, [activeWorktreeId, describe, groupLook, groups, profiles, resumeInChat, rowState, t])
}
