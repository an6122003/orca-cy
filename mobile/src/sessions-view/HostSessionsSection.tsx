import { Pressable, Text, View } from 'react-native'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { pressedStyle, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { triggerSelection } from '../platform/haptics/haptics'
import { setHostProjectsView, type HostProjectsView } from './host-projects-view-store'
import { MobileSessionsViewBody } from './MobileSessionsViewBody'
import type { useMobileSessionsView } from './use-mobile-sessions-view'

/** The quiet switch under Bots between sessions and workspace cards, as the desktop sidebar has. */
export function HostProjectsViewSwitch({
  hostId,
  view
}: {
  hostId: string | undefined
  view: HostProjectsView
}) {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const next: HostProjectsView = view === 'sessions' ? 'workspaces' : 'sessions'
  return (
    <Pressable
      style={({ pressed }) => [styles.switch, pressed && pressedStyle]}
      disabled={!hostId}
      accessibilityRole="button"
      onPress={() => {
        if (hostId) {
          triggerSelection()
          setHostProjectsView(hostId, next)
        }
      }}
    >
      <Text style={styles.switchText}>
        {next === 'workspaces'
          ? t('sessionsView.showWorkspaces', 'Show workspaces instead')
          : t('sessionsView.showSessions', 'Show sessions instead')}
      </Text>
    </Pressable>
  )
}

/** The host list's Sessions view below Bots: the computer's sessions, cloud ones first. */
export function HostSessionsSection({
  hostId,
  view,
  search
}: {
  hostId: string | undefined
  view: ReturnType<typeof useMobileSessionsView>
  search: string
}) {
  const styles = useThemedStyles(stylesSheet)
  return (
    <View style={styles.section}>
      <HostProjectsViewSwitch hostId={hostId} view="sessions" />
      <View style={styles.cards}>
        <MobileSessionsViewBody view={view} search={search} />
      </View>
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  section: { paddingBottom: spacing.lg },
  // Rows inset as the desktop sidebar's, so names line up with the page's headers.
  cards: { paddingHorizontal: spacing.sm },
  // On the Bots header's edge, under Sessions and Workspaces alike.
  switch: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg
  },
  switchText: { ...type.footnote, color: colors.accentBlue }
}))
