import { ChevronDown, Cloud, CornerDownRight, GitFork } from 'lucide-react-native'
import { ActivityIndicator, Animated, Pressable, Text, View } from 'react-native'
import { MobileAgentIcon } from '../components/icons/MobileAgentIcon'
import { useWorkingPulse } from '../components/motion/use-working-motion'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useReduceMotion } from '../platform/accessibility/use-reduced-motion'
import { triggerMediumImpact } from '../platform/haptics/haptics'
import { radii, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import type {
  MobileSessionsViewGroupBot,
  MobileSessionsViewState
} from './sessions-view-operations'
import { MobileRepoIcon } from '../components/icons/MobileRepoIcon'
import { readMobileRepoIcon } from '../host-screen/host-screen-reply-schema'
import { MobileBotAvatar } from '../bots/MobileBotAvatar'
import { mobileBotAvatarSource } from '../bots/host-bot-row-facts'

// The desktop sidebar's Sessions rows on the phone: one line with the app's icon and the title,
// and at its end a dot while the session works (amber, pulsing), waits on the person (orange) or
// has a reply they haven't read (blue). A working or waiting row is tinted, as on the computer.

// Each nesting level indents a sub-session by this much, as the desktop rows do.
const INDENT = 16
const ROW_PAD = spacing.sm

type State = NonNullable<MobileSessionsViewState>

function StateDot({ state }: { state: State }) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const reduceMotion = useReduceMotion()
  const pulse = useWorkingPulse(state === 'working' && !reduceMotion)
  const color =
    state === 'needs-you'
      ? colors.agentQuestion
      : state === 'unread'
        ? colors.accentBlue
        : colors.agentWorking
  return (
    <Animated.View
      ref={pulse.ref}
      style={[styles.dot, { backgroundColor: color }, pulse.style]}
      aria-hidden
    />
  )
}

export type MobileSessionRowProps = {
  title: string
  state: MobileSessionsViewState
  /** The app that holds it, for its icon: `claude`, `codex`… Cloud rows, as on the computer, have none. */
  agent: string | null
  /** The project a cloud session works in, before the row's end. */
  project?: string | null
  /** Words at the row's end when no dot shows: a cloud session's age. */
  trailing?: string | null
  /** How many parents it sits under. */
  depth?: number
  /** Forked from its parent rather than started by it; marked with a fork, not an arrow. */
  fork?: boolean
  busy: boolean
  disabled: boolean
  /** Opens only on the computer: faded as there, a tap says why. */
  dimmed?: boolean
  onPress: () => void
  onLongPress?: () => void
}

export function MobileSessionRow(props: MobileSessionRowProps) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const { state, onLongPress } = props
  const stateLabel =
    state === 'needs-you'
      ? t('sessionsView.needsYou', 'Needs you')
      : state === 'unread'
        ? t('sessionsView.unread', 'Unread reply')
        : state === 'working'
          ? t('sessionsView.working', 'Working…')
          : null
  const active = state === 'working' || state === 'needs-you'
  const depth = props.depth ?? 0
  const Connector = props.fork ? GitFork : CornerDownRight
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={stateLabel ? `${props.title}, ${stateLabel}` : props.title}
      accessibilityState={{ disabled: props.disabled, busy: props.busy }}
      disabled={props.disabled}
      style={({ pressed }) => [
        styles.row,
        { paddingLeft: depth > 0 ? ROW_PAD + (depth - 1) * INDENT : ROW_PAD },
        state === 'working' && styles.rowWorking,
        state === 'needs-you' && styles.rowNeedsYou,
        pressed && styles.rowPressed,
        (props.disabled || props.dimmed) && styles.rowDisabled
      ]}
      onPress={props.onPress}
      onLongPress={
        onLongPress
          ? () => {
              triggerMediumImpact()
              onLongPress()
            }
          : undefined
      }
      delayLongPress={400}
    >
      {depth > 0 ? (
        <View style={styles.connector} aria-hidden importantForAccessibility="no-hide-descendants">
          <Connector size={13} color={colors.textMuted} />
        </View>
      ) : null}
      {props.agent ? (
        <View style={styles.icon} aria-hidden importantForAccessibility="no-hide-descendants">
          <MobileAgentIcon agentId={props.agent} size={15} />
        </View>
      ) : null}
      <Text
        style={[
          styles.title,
          active && styles.titleActive,
          state === 'needs-you' && styles.titleNeedsYou
        ]}
        numberOfLines={1}
      >
        {props.title}
      </Text>
      {props.project ? (
        <Text style={[styles.trailing, styles.project]} numberOfLines={1}>
          {props.project}
        </Text>
      ) : null}
      {props.busy ? (
        <ActivityIndicator size="small" color={colors.textSecondary} />
      ) : state ? (
        <View style={styles.dotBox}>
          <StateDot state={state} />
        </View>
      ) : props.trailing ? (
        <Text style={styles.trailing} numberOfLines={1}>
          {props.trailing}
        </Text>
      ) : null}
    </Pressable>
  )
}

/** A project's or a cloud profile's name over its rows, folding them away when tapped. */
const MAX_GROUP_BOTS = 3

export function MobileSessionGroupHeader(props: {
  label: string
  cloud?: boolean
  /** The Orca project's mark, as the desktop header draws it. */
  mark?: { icon: unknown; color: string } | null
  /** Bots that work on the group's folder. */
  bots?: readonly MobileSessionsViewGroupBot[]
  collapsed: boolean
  first: boolean
  onToggle: () => void
}) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const bots = props.bots ?? []
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: !props.collapsed }}
      onPress={props.onToggle}
      style={({ pressed }) => [
        styles.header,
        !props.first && styles.headerGap,
        pressed && styles.headerPressed
      ]}
    >
      {props.cloud ? <Cloud size={14} color={colors.textSecondary} /> : null}
      {props.mark ? (
        <MobileRepoIcon
          repoIcon={readMobileRepoIcon(props.mark.icon)}
          size={15}
          color={props.mark.color}
        />
      ) : null}
      <Text style={styles.headerLabel} numberOfLines={1}>
        {props.label}
      </Text>
      <View style={props.collapsed ? styles.chevronFolded : undefined}>
        <ChevronDown size={14} color={colors.textMuted} />
      </View>
      {bots.length > 0 ? (
        <View style={styles.bots} accessibilityLabel={bots.map((bot) => bot.name).join(', ')}>
          {bots.slice(0, MAX_GROUP_BOTS).map((bot) => (
            <MobileBotAvatar key={bot.id} avatar={mobileBotAvatarSource(bot)} size={16} />
          ))}
          {bots.length > MAX_GROUP_BOTS ? (
            <Text style={styles.botsMore}>+{bots.length - MAX_GROUP_BOTS}</Text>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  )
}

/** The desktop group's "Show N more" / "Show fewer" row. */
export function MobileSessionMoreRow(props: { label: string; onPress: () => void }) {
  const styles = useThemedStyles(stylesSheet)
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      style={({ pressed }) => [styles.row, styles.more, pressed && styles.rowPressed]}
    >
      <Text style={styles.moreLabel}>{props.label}</Text>
    </Pressable>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 40,
    paddingRight: ROW_PAD,
    borderRadius: radii.tile
  },
  rowWorking: { backgroundColor: colors.agentWorkingTint },
  rowNeedsYou: { backgroundColor: colors.agentQuestionTint },
  rowPressed: { backgroundColor: colors.translucentFill },
  rowDisabled: { opacity: 0.45 },
  icon: { width: 16, alignItems: 'center', justifyContent: 'center' },
  title: { ...type.rowTitle, fontSize: 15, flex: 1, minWidth: 0, color: colors.textPrimary },
  titleActive: { fontWeight: '500' },
  titleNeedsYou: { color: colors.agentQuestionText },
  trailing: { ...type.meta, flexShrink: 0, color: colors.textMuted },
  project: { maxWidth: '35%' },
  dotBox: { width: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: radii.pill },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 34,
    paddingHorizontal: ROW_PAD,
    borderRadius: radii.tile
  },
  headerGap: { marginTop: spacing.md },
  headerPressed: { opacity: 0.6 },
  headerLabel: {
    ...type.sectionHeader,
    fontWeight: '600',
    flexShrink: 1,
    minWidth: 0,
    color: colors.textSecondary
  },
  chevronFolded: { transform: [{ rotate: '-90deg' }] },
  connector: { width: 14, alignItems: 'center', marginRight: -2 },
  bots: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: spacing.xs },
  botsMore: { ...type.meta, color: colors.textMuted, marginLeft: 2 },
  more: { minHeight: 36 },
  moreLabel: { ...type.rowSubtitle, color: colors.textMuted }
}))
