import { useMemo } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { TailscaleMachine } from '../../../../../../shared/remote-runtime/tailscale-machines/tailscale-machine-contract'
import { isTailscaleMachinePaired } from '../../../../../../shared/remote-runtime/tailscale-machines/tailscale-machine-paired'
import { HostListOverflowNote } from '../../../host-picker/HostListOverflowNote'
import { HostListSearchField } from '../../../host-picker/HostListSearchField'
import { useBoundedHostRows } from '../../../host-picker/use-bounded-host-rows'
import { TailscaleMachineRow } from './TailscaleMachineRow'
import type { TailscalePairFailureView } from './use-tailscale-machines'

type TailscaleMachineListProps = {
  machines: TailscaleMachine[]
  defaultSshUser: string | null
  pairingId: string | null
  disabled: boolean
  failures: Record<string, TailscalePairFailureView>
  onPair: (machine: TailscaleMachine, sshUser: string | undefined) => void
}

export function TailscaleMachineList({
  machines,
  defaultSshUser,
  pairingId,
  disabled,
  failures,
  onPair
}: TailscaleMachineListProps): React.JSX.Element {
  const environments = useAppStoreKey('runtimeEnvironments')
  const rows = useMemo(
    () =>
      machines.map((machine) => ({
        id: machine.id,
        label: machine.hostName,
        searchText: [machine.ipv4, machine.dnsName].filter(Boolean).join(' '),
        machine
      })),
    [machines]
  )
  // A company tailnet can list hundreds of devices; the ones running Orca stay in view.
  const orcaRunningIds = useMemo(
    () => new Set(machines.filter((machine) => machine.orcaRunning).map((machine) => machine.id)),
    [machines]
  )
  const bounded = useBoundedHostRows(rows, orcaRunningIds)

  return (
    <div className="divide-y divide-border rounded-lg border border-border bg-card">
      {bounded.searchable ? (
        <HostListSearchField value={bounded.query} onChange={bounded.setQuery} />
      ) : null}
      {bounded.shown.map((row) => (
        <TailscaleMachineRow
          key={row.id}
          machine={row.machine}
          paired={isTailscaleMachinePaired(row.machine, environments)}
          defaultSshUser={defaultSshUser}
          pairing={pairingId === row.id}
          disabled={disabled}
          failure={failures[row.id]}
          onPair={(sshUser) => onPair(row.machine, sshUser)}
        />
      ))}
      <HostListOverflowNote hiddenCount={bounded.hiddenCount} />
    </div>
  )
}
