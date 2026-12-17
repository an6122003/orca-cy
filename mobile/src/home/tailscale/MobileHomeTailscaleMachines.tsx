import { useCallback } from 'react'
import { ActivityIndicator, Text } from 'react-native'
import { Laptop, Monitor, Server } from 'lucide-react-native'
import {
  LIST_LEADING_INSET,
  LIST_ROW_PADDING,
  ListGroup,
  ListRow
} from '../../components/list/ListGroup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { MobileHomeSectionHeading } from '../MobileHomeSectionHeading'
import type { MobileHomeData } from '../use-mobile-home-data'
import { tailscaleMachineOsLabel } from './home-tailscale-machines'
import type { HomeTailscaleMachine } from './tailscale-machine-operations'
import { useHomeTailscaleMachines } from './use-home-tailscale-machines'

const OS_ICONS = { linux: Server, windows: Monitor, macOS: Laptop } as const

/** Under Home's computers: the Tailscale machines a connected computer sees, each paired with a tap. */
export function MobileHomeTailscaleMachines(props: { data: MobileHomeData; active: boolean }) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(stylesSheet)
  const { allClients, connectedHosts, hostCatalog } = props.data
  const clientOf = useCallback(
    (hostId: string) => allClients.find((entry) => entry.hostId === hostId)?.client ?? null,
    [allClients]
  )
  const tailscale = useHomeTailscaleMachines({
    connectedHosts,
    clientOf,
    savedHosts: hostCatalog,
    active: props.active
  })
  if (!tailscale.reporter || tailscale.machines.length === 0) {
    return null
  }
  return (
    <>
      <MobileHomeSectionHeading
        flush
        first={false}
        title={t('home.tailscaleMachines.heading', 'Tailscale machines')}
        aside={t('home.tailscaleMachines.via', 'From {{computer}}', {
          computer: tailscale.reporter.name
        })}
      />
      <ListGroup separatorInset={LIST_LEADING_INSET}>
        {tailscale.machines.map((machine) => (
          <TailscaleMachineRow
            key={machine.id}
            machine={machine}
            pairing={tailscale.pairingId === machine.id}
            busy={tailscale.pairingId !== null}
            problem={tailscale.problems[machine.id]}
            onPair={tailscale.pair}
          />
        ))}
      </ListGroup>
      <Text style={styles.hint}>
        {t(
          'home.tailscaleMachines.phoneHint',
          'Turn on the Tailscale app on this phone to reach these machines.'
        )}
      </Text>
    </>
  )
}

function TailscaleMachineRow(props: {
  machine: HomeTailscaleMachine
  pairing: boolean
  busy: boolean
  problem: string | undefined
  onPair: (machine: HomeTailscaleMachine) => void
}) {
  const { machine, onPair } = props
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const Icon = OS_ICONS[machine.os]
  const os = tailscaleMachineOsLabel(machine.os, t)
  const subtitle = props.pairing
    ? t('home.tailscaleMachines.pairing', 'Getting a pairing link…')
    : (props.problem ?? os)
  const leading = <Icon size={18} color={colors.textSecondary} />
  if (!machine.orcaRunning) {
    const note = t('home.tailscaleMachines.orcaNotRunning', 'Orca not running')
    return (
      <ListRow
        title={machine.hostName}
        emphasis="content"
        subtitle={os}
        leading={leading}
        value={note}
        valueColor={colors.textMuted}
        accessible
        accessibilityLabel={`${machine.hostName}, ${os}, ${note}`}
      />
    )
  }
  const action = t('home.tailscaleMachines.pair', 'Pair')
  return (
    <ListRow
      title={machine.hostName}
      emphasis="content"
      subtitle={subtitle}
      subtitleColor={props.problem && !props.pairing ? colors.statusRed : undefined}
      leading={leading}
      value={props.pairing ? undefined : action}
      valueColor={colors.accentBlue}
      accessory={props.pairing ? <ActivityIndicator size="small" /> : undefined}
      busy={props.busy}
      accessibilityLabel={`${machine.hostName}, ${subtitle}, ${action}`}
      onPress={() => onPair(machine)}
    />
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  hint: {
    ...type.footnote,
    color: colors.textMuted,
    paddingHorizontal: LIST_ROW_PADDING,
    paddingTop: spacing.sm
  }
}))
