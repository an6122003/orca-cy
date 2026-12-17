import { ScrollView } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLocalSearchParams } from 'expo-router'
import { ChevronLeft, RefreshCw } from 'lucide-react-native'
import { NavBar } from '../components/nav-bar/NavBar'
import { NavBarButton, NavBarButtonOnSheetContext } from '../components/nav-bar/NavBarButton'
import { TransientToast, useTransientToast } from '../components/feedback/TransientToast'
import { useRouteHandoff } from '../navigation/route-handoff'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileSessionsView } from './use-mobile-sessions-view'
import { MobileSessionsViewBody } from './MobileSessionsViewBody'

/** The Sessions view as a page of its own, from the host list's "…" menu. */
export function MobileSessionsViewScreen() {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const router = useRouteHandoff()
  const insets = useSafeAreaInsets()
  const { hostId } = useLocalSearchParams<{ hostId: string }>()
  const { message: toastMessage, showToast } = useTransientToast()
  const view = useMobileSessionsView(hostId, showToast)
  const nothingYet = view.groups === undefined && view.profiles === undefined

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <NavBarButtonOnSheetContext.Provider value>
        <NavBar
          style={styles.bar}
          leading={
            <NavBarButton
              icon={ChevronLeft}
              onPress={() => router.back()}
              accessibilityLabel={t('common.back', 'Back')}
            />
          }
          title={t('sessionsView.title', 'Sessions')}
          refreshing={view.refreshing}
          trailing={
            <NavBarButton
              icon={RefreshCw}
              onPress={() => void view.refresh()}
              disabled={view.connState !== 'connected' || view.refreshing}
              accessibilityLabel={t('sessionsView.refresh', 'Refresh sessions')}
            />
          }
        />
      </NavBarButtonOnSheetContext.Provider>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          nothingYet && { flexGrow: 1 },
          { paddingBottom: insets.bottom + spacing.xl }
        ]}
      >
        <MobileSessionsViewBody view={view} />
      </ScrollView>
      <TransientToast message={toastMessage} bottomInset={insets.bottom} />
    </SafeAreaView>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  container: { flex: 1, backgroundColor: colors.groupedPage },
  bar: { backgroundColor: colors.groupedPage },
  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm }
}))
