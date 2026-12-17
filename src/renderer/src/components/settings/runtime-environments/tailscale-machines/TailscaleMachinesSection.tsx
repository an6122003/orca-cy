import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import type { TailscaleMachinesPreloadApi } from '../../../../../../preload/api/runtime/tailscale-machines-api'
import type { RuntimeStatus } from '../../../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import { LoadingSpinner } from '../../../ui/LoadingSpinner'
import { Button } from '../../../ui/button'
import { TailscaleMachineList } from './TailscaleMachineList'
import { tailscaleMachinesUnavailableLabel } from './tailscale-machine-copy'
import { useTailscaleMachines, type TailscalePairSuccess } from './use-tailscale-machines'

type TailscaleMachinesSectionProps = {
  /** Reloads the servers list with the new server's verified status. */
  onPaired: (verified: { environmentId: string; runtimeStatus: RuntimeStatus }) => Promise<void>
}

/** Settings → Remote Orca servers: tailnet machines that run Orca, each paired with one click. */
export function TailscaleMachinesSection(
  props: TailscaleMachinesSectionProps
): React.JSX.Element | null {
  // The web client can't run the Tailscale CLI or ssh.
  const api = isWebClientLocation() ? undefined : window.api.runtimeEnvironments.tailscaleMachines
  return api ? <TailscaleMachinesPanel api={api} {...props} /> : null
}

function TailscaleMachinesPanel({
  api,
  onPaired
}: TailscaleMachinesSectionProps & { api: TailscaleMachinesPreloadApi }): React.JSX.Element {
  const t = useTranslate()
  const handlePaired = async (result: TailscalePairSuccess): Promise<void> => {
    await onPaired({ environmentId: result.environment.id, runtimeStatus: result.runtimeStatus })
    toast.success(
      result.updatedExisting
        ? t(
            'auto.components.settings.RuntimeEnvironmentsPane.serverAlreadyPaired',
            'This server is already paired as {{value0}}; updated its connection.',
            { value0: result.environment.name }
          )
        : t(
            'auto.components.settings.RuntimeEnvironmentsPane.connectedNewProjectsRowMenuHint',
            'Connected to {{value0}}. To create new projects there by default, choose Open new projects here in its ⋯ menu.',
            { value0: result.environment.name }
          )
    )
  }
  const { loading, list, refreshing, refresh, pairingId, failures, pair } = useTailscaleMachines(
    api,
    handlePaired
  )
  const unavailable = loading ? null : tailscaleMachinesUnavailableLabel(list, t)
  const ready = list?.state === 'ready' ? list : null

  let body: React.ReactNode = null
  if (loading) {
    body = (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <LoadingSpinner className="size-3" />
        {t('auto.components.settings.tailscaleMachines.loading', 'Looking for machines…')}
      </p>
    )
  } else if (unavailable) {
    body = <p className="text-xs text-muted-foreground">{unavailable}</p>
  } else if (ready && ready.machines.length === 0) {
    body = (
      <p className="text-xs text-muted-foreground">
        {t(
          'auto.components.settings.tailscaleMachines.none',
          'No other computers on your tailnet are online.'
        )}
      </p>
    )
  } else if (ready) {
    body = (
      <TailscaleMachineList
        machines={ready.machines}
        defaultSshUser={ready.defaultSshUser}
        pairingId={pairingId}
        disabled={pairingId !== null || refreshing}
        failures={failures}
        onPair={(machine, sshUser) => void pair(machine, sshUser)}
      />
    )
  }

  return (
    <div className="scroll-mt-8 space-y-2" data-settings-section="tailscale-machines">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 space-y-0.5">
          <div className="text-sm font-medium">
            {t('auto.components.settings.tailscaleMachines.title', 'Your Tailscale machines')}
          </div>
          {ready ? (
            <p className="text-xs text-muted-foreground">
              {t(
                'auto.components.settings.tailscaleMachines.description',
                'Pair a machine that runs Orca. Orca logs in over SSH to get its access link.'
              )}
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading || refreshing || pairingId !== null}
          onClick={() => void refresh()}
        >
          {refreshing ? <LoadingSpinner className="size-3" /> : <RefreshCw />}
          {t('auto.components.settings.tailscaleMachines.refresh', 'Refresh')}
        </Button>
      </div>
      {body}
    </div>
  )
}
