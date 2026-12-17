import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import {
  Alert,
  Animated as ScrollAnimated,
  RefreshControl,
  Text,
  View,
  type StyleProp,
  type ViewStyle
} from 'react-native'
import type { HostProfile } from '../../host-catalog/host-profile'
import { useHostDisplay } from '../../host-descriptors/use-host-display'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { MobileSessionsViewBody } from '../../sessions-view/MobileSessionsViewBody'
import { useMobileSessionsView } from '../../sessions-view/use-mobile-sessions-view'
import { spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { MobileHomeTabTitleState } from './MobileHomeTabHeader'

// The Agents tab's Sessions view: each computer's Sessions list as its sidebar shows it, cloud
// sessions first, in the sidebar's rows. A row opens as a chat, as on the computer.

// The pull's spinner stays at least this long, so a quick read still shows it ran.
const PULL_SPIN_MS = 700

/** A failed open, as an alert: Android cuts an alert's title at two lines, so the reason is its body. */
function useShowError(): (message: string) => void {
  const t = useMobileTranslation()
  return useCallback(
    (message: string) =>
      Alert.alert(t('sessionsView.openFailed', "Couldn't open this chat."), message),
    [t]
  )
}

/** One computer's sessions; it reads them while the tab shows them. */
function HostSessions(props: {
  host: HostProfile
  nameDesktop: boolean
  search: string
  active: boolean
  refreshes: number
}) {
  const styles = useThemedStyles(stylesSheet)
  const showError = useShowError()
  const view = useMobileSessionsView(props.host.id, showError, props.active, true)
  const title = useHostDisplay(props.host).title
  const { refresh } = view
  const seen = useRef(props.refreshes)
  useEffect(() => {
    if (props.refreshes !== seen.current) {
      seen.current = props.refreshes
      void refresh()
    }
  }, [props.refreshes, refresh])
  return (
    <View style={styles.host}>
      {props.nameDesktop ? (
        <Text style={styles.hostTitle} numberOfLines={1}>
          {title}
        </Text>
      ) : null}
      <MobileSessionsViewBody view={view} search={props.search} />
    </View>
  )
}

export function MobileHomeSessionsList(props: {
  hosts: readonly HostProfile[]
  /** More than one computer shows: each one's sessions carry its name. */
  nameDesktop: boolean
  search: string
  active: boolean
  tabTitle: MobileHomeTabTitleState
  empty: ReactElement | null
  contentContainerStyle: StyleProp<ViewStyle>
}) {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const [refreshes, setRefreshes] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  useEffect(() => {
    if (!refreshing) {
      return
    }
    const timer = setTimeout(() => setRefreshing(false), PULL_SPIN_MS)
    return () => clearTimeout(timer)
  }, [refreshing])
  return (
    <ScrollAnimated.ScrollView
      {...props.tabTitle.scrollProps}
      contentContainerStyle={[styles.content, props.contentContainerStyle]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true)
            setRefreshes((count) => count + 1)
          }}
          tintColor={colors.textSecondary}
          colors={[colors.textSecondary]}
        />
      }
    >
      {props.hosts.length === 0
        ? props.empty
        : props.hosts.map((host) => (
            <HostSessions
              key={host.id}
              host={host}
              nameDesktop={props.nameDesktop}
              search={props.search}
              active={props.active}
              refreshes={refreshes}
            />
          ))}
    </ScrollAnimated.ScrollView>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  content: { paddingTop: spacing.xs },
  host: { paddingHorizontal: spacing.sm, paddingBottom: spacing.lg },
  hostTitle: {
    ...type.sectionHeaderProminent,
    color: colors.textPrimary,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.sm
  }
}))
