import { useState } from 'react'
import { MonitorUp } from 'lucide-react'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { useAppStore } from '@/store/index'
import { getAiVaultResumeWorkspaceExecutionHostId } from '@/lib/agent-session/resume/history/ai-vault-resume-target'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'
import { openInClaudeApp } from './open-workspace-in-claude-app'

/** The workspace's Claude session in the Claude app. Only for one on this computer, where that app
 *  can read the session. */
export function OpenInClaudeAppMenuItem({
  workspaceId,
  path,
  chatId,
  disabled
}: {
  workspaceId: string
  path: string
  chatId?: string
  disabled?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  // Read once: the item mounts with its menu, and a workspace doesn't change hosts while it is open.
  const [local] = useState(
    () =>
      getAiVaultResumeWorkspaceExecutionHostId(useAppStore.getState(), workspaceId) ===
      LOCAL_EXECUTION_HOST_ID
  )
  if (!local || isWebClientLocation()) {
    return null
  }
  return (
    <DropdownMenuItem
      disabled={disabled}
      onSelect={() => openInClaudeApp({ workspaceId, path, chatId })}
    >
      <MonitorUp className="size-3.5" />
      {t('sidebar.claudeApp.open', 'Open in Claude app')}
    </DropdownMenuItem>
  )
}
