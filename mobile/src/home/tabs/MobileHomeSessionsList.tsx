import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert,
  Animated as ScrollAnimated,
  Pressable,
  RefreshControl,
  Text,
  View,
  type StyleProp,
  type ViewStyle
} from 'react-native'
import { ChevronDown, SquareTerminal } from 'lucide-react-native'
import type { HostProfile } from '../../host-catalog/host-profile'
import { useHostDisplay } from '../../host-descriptors/use-host-display'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { MobileSessionsViewBody } from '../../sessions-view/MobileSessionsViewBody'
import { useMobileSessionsView } from '../../sessions-view/use-mobile-sessions-view'
import { setComputerFolded, useComputerFolded } from '../../sessions-view/computer-fold-store'
import { triggerSelection } from '../../platform/haptics/haptics'
import { spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { MobileHomeTabEmpty } from './MobileHomeTabEmpty'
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

/** A computer's name over its sessions, folding them away when tapped, as a group's name does. */
function HostSessionsHeader(props: { title: string; folded: boolean; onToggle: () => void }) {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: !props.folded }}
      onPress={props.onToggle}
      style={({ pressed }) => [styles.hostHeader, pressed && styles.hostHeaderPressed]}
    >
      <Text style={styles.hostTitle} numberOfLines={1}>
        {props.title}
      </Text>
      <View style={props.folded ? styles.chevronFolded : undefined}>
        <ChevronDown size={16} color={colors.textMuted} />
      </View>
    </Pressable>
  )
}

/** One computer's sessions; it reads them while the tab shows them and they aren't folded away. */
function HostSessions(props: {
  host: HostProfile
  nameDesktop: boolean
  search: string
  active: boolean
  refreshes: number
}) {
  const styles = useThemedStyles(stylesSheet)
  const showError = useShowError()
  // Only a named computer folds: with one computer its sessions always show.
  const folded = useComputerFolded('sessions', props.host.id) && props.nameDesktop
  const view = useMobileSessionsView(props.host.id, showError, props.active && !folded, true)
  const title = useHostDisplay(props.host).title
  const { refresh } = view
  const seen = useRef(props.refreshes)
  useEffect(() => {
    if (props.refreshes !== seen.current) {
      seen.current = props.refreshes
      if (!folded) {
        void refresh()
      }
    }
  }, [folded, props.refreshes, refresh])
  return (
    <View style={styles.host}>
      {props.nameDesktop ? (
        <HostSessionsHeader
          title={title}
          folded={folded}
          onToggle={() => {
            triggerSelection()
            setComputerFolded('sessions', props.host.id, !folded)
          }}
        />
      ) : null}
      {folded ? null : <MobileSessionsViewBody view={view} search={props.search} />}
    </View>
  )
}

function NoComputerPaired() {
  const t = useMobileTranslation()
  const styles = useThemedStyles(stylesSheet)
  return (
    <View style={styles.empty}>
      <MobileHomeTabEmpty
        icon={SquareTerminal}
        title={t('home.agents.noSessions', 'No computer paired')}
        message={t('homeSessions.pairComputer', 'Pair a computer to see its sessions here.')}
      />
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
  /** The paired computers are read; until then an empty list says nothing. */
  loaded: boolean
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
        ? props.loaded && <NoComputerPaired />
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
  empty: { paddingHorizontal: spacing.lg },
  host: { paddingHorizontal: spacing.sm, paddingBottom: spacing.lg },
  hostHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.sm
  },
  hostHeaderPressed: { opacity: 0.6 },
  hostTitle: {
    ...type.sectionHeaderProminent,
    flexShrink: 1,
    minWidth: 0,
    color: colors.textPrimary
  },
  chevronFolded: { transform: [{ rotate: '-90deg' }] }
}))
