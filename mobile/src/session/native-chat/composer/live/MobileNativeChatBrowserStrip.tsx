import { memo, useContext, useState } from 'react'
import { Animated, Image, Pressable, Text, View } from 'react-native'
import { ChevronRight } from 'lucide-react-native'
import {
  makeBrowserFrameCacheKey,
  peekCachedBrowserFrame
} from '../../../../browser/screencast/mobile-browser-frame-state'
import type { MobileBrowserViewMode } from '../../../../browser/screencast/browser-screencast-request-parameters'
import { useWorkingPulse } from '../../../../components/motion/use-working-motion'
import { useMobileTranslation } from '../../../../i18n/use-mobile-translation'
import { useReduceMotion } from '../../../../platform/accessibility/use-reduced-motion'
import { radii, spacing, typography } from '../../../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../../../theme/themed-styles'
import { useMobileColors } from '../../../../theme/use-mobile-color-scheme'
import { MobileSessionTabMark } from '../../../tabs/MobileSessionTabMark'
import { getMobileSessionTabTitle } from '../../../tabs/mobile-terminal-tab-agent'
import type { MobileBrowserTab } from '../../../tabs/mobile-session-tabs'
import {
  trayStripStylesSheet,
  useTrayStripListStyle
} from '../../input/tasks/mobile-native-chat-tray-strip-styles'
import { mobileBrowserTabHost } from './mobile-chat-browser-tab'
import { MobileNativeChatBrowserStripContext } from './mobile-native-chat-browser-strip-context'

const MARK_SIZE = 14
const VIEW_MODES: readonly MobileBrowserViewMode[] = ['web', 'mobile']

// Never a stream of its own: a phone screencast locks the Mac's input and ends the phone's other
// stream. Only a frame the tab's full view already drew and cached is shown.
function cachedPageStill(worktreeId: string, browserPageId: string | null): string | null {
  for (const viewMode of VIEW_MODES) {
    const frame = peekCachedBrowserFrame(
      makeBrowserFrameCacheKey(worktreeId, browserPageId, viewMode)
    )
    if (frame) {
      return frame.uri
    }
  }
  return null
}

/** The page's cached still as a small thumbnail, else its favicon, else the globe. */
function PageMark({ tab, still }: { tab: MobileBrowserTab; still: string | null }) {
  const styles = useThemedStyles(stylesSheet)
  const [failedStill, setFailedStill] = useState<string | null>(null)
  if (still && still !== failedStill) {
    return (
      <Image
        source={{ uri: still }}
        style={styles.thumbnail}
        resizeMode="cover"
        fadeDuration={0}
        onError={() => setFailedStill(still)}
      />
    )
  }
  return <MobileSessionTabMark row={{ tab, agentId: null }} size={MARK_SIZE} />
}

/** The Orca browser tab the chat's agent drives on the computer: its page, site and whether the
 *  agent acts on it now. A tap opens the tab's live view. */
function MobileNativeChatBrowserStripImpl(): React.JSX.Element | null {
  const model = useContext(MobileNativeChatBrowserStripContext)
  const strip = useThemedStyles(trayStripStylesSheet)
  const stripList = useTrayStripListStyle()
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const reduceMotion = useReduceMotion()
  const live = model?.tab.agentDriving === true
  const pulse = useWorkingPulse(live && !reduceMotion)
  if (!model) {
    return null
  }
  const { tab, worktreeId, open } = model
  const title = getMobileSessionTabTitle(tab, t)
  const host = mobileBrowserTabHost(tab.url)
  const label = live
    ? t('chat.browserStrip.openLive', 'Open {{title}}, agent is using it', { title })
    : t('chat.browserStrip.open', 'Open {{title}}', { title })
  return (
    <View style={stripList} testID="browser-strip">
      <View style={strip.box}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          hitSlop={spacing.xs}
          style={({ pressed }) => [strip.header, pressed && strip.pressed]}
          onPress={open}
        >
          <PageMark key={tab.id} tab={tab} still={cachedPageStill(worktreeId, tab.browserPageId)} />
          <View style={styles.text}>
            <Text style={styles.title} numberOfLines={1} ellipsizeMode="tail">
              {title}
            </Text>
            {host && host !== title ? (
              <Text style={styles.host} numberOfLines={1} ellipsizeMode="tail">
                {host}
              </Text>
            ) : null}
          </View>
          {live ? (
            <View style={styles.live} importantForAccessibility="no" accessibilityElementsHidden>
              <Animated.View ref={pulse.ref} style={[styles.liveDot, pulse.style]} aria-hidden />
              <Text style={styles.liveText}>{t('chat.browserStrip.live', 'Live')}</Text>
            </View>
          ) : null}
          <ChevronRight size={14} color={colors.textMuted} strokeWidth={2} />
        </Pressable>
      </View>
    </View>
  )
}

export const MobileNativeChatBrowserStrip = memo(MobileNativeChatBrowserStripImpl)

const stylesSheet = themedStyleSheet((colors) => ({
  thumbnail: {
    width: 28,
    height: 20,
    borderRadius: radii.mark,
    backgroundColor: colors.translucentFill
  },
  text: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  // The host shrinks first, so a long site name never hides the page's title.
  title: {
    flexShrink: 1,
    color: colors.textPrimary,
    fontSize: typography.metaSize,
    fontWeight: '500'
  },
  host: {
    flexShrink: 2,
    color: colors.textMuted,
    fontSize: typography.metaSize
  },
  live: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.agentWorking
  },
  liveText: {
    color: colors.textSecondary,
    fontSize: typography.metaSize
  }
}))
