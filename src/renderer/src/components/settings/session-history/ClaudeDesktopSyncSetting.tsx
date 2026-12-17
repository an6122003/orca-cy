import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import {
  resolveClaudeDesktopSyncMode,
  type ClaudeDesktopSyncMode
} from '../../../../../shared/claude-desktop/claude-desktop-sync-settings'
import { useTranslate } from '@/i18n/use-translate'
import { SettingsRow } from '../form-controls/SettingsFormControls'
import { SettingsSegmentedControl } from '../form-controls/SettingsSegmentedControl'
import { SettingsGroup } from '../section-layout/SettingsGroup'

/** Whether Claude chats started in Orca also show in Claude Desktop's sidebar. */
export function ClaudeDesktopSyncSetting({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const mode = resolveClaudeDesktopSyncMode(settings)
  const change = (next: ClaudeDesktopSyncMode): void => {
    void updateSettings({
      claudeDesktopSyncMode: next,
      claudeDesktopSyncSince:
        next === 'off'
          ? null
          : mode === 'off'
            ? Date.now()
            : (settings.claudeDesktopSyncSince ?? null)
    })
  }
  return (
    <SettingsGroup>
      <SettingsRow
        id="claude-desktop-sync"
        setting="claudeDesktopSyncMode"
        label={t('sessionHistory.claudeDesktopSync.label', 'Add Orca chats to Claude Desktop')}
        description={t(
          'sessionHistory.claudeDesktopSync.description',
          'New Claude chats from Orca also appear in Claude Desktop once their first turn ends. Claude Desktop opens each one when it is added. Any session can also be added from its menu in the Sessions list.'
        )}
        control={
          <SettingsSegmentedControl
            size="sm"
            value={mode}
            onChange={change}
            ariaLabel={t(
              'sessionHistory.claudeDesktopSync.label',
              'Add Orca chats to Claude Desktop'
            )}
            options={[
              { value: 'off', label: t('sessionHistory.claudeDesktopSync.off', 'Off') },
              { value: 'chats', label: t('sessionHistory.claudeDesktopSync.chats', 'Chats') },
              {
                value: 'chats-and-bots',
                label: t('sessionHistory.claudeDesktopSync.chatsAndBots', 'Chats and bots')
              }
            ]}
          />
        }
      />
    </SettingsGroup>
  )
}
