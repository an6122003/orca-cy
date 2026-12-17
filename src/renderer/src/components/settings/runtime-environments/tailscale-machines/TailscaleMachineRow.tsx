import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { TailscaleMachine } from '../../../../../../shared/remote-runtime/tailscale-machines/tailscale-machine-contract'
import { isValidSshUser } from '../../../../../../shared/remote-runtime/tailscale-machines/tailscale-ssh-user-name'
import { LoadingSpinner } from '../../../ui/LoadingSpinner'
import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'
import { ServerListRow, ServerRowTag } from '../../host-rows/ServerListRow'
import { tailscaleMachineOsLabel, tailscalePairFailureLabel } from './tailscale-machine-copy'
import type { TailscalePairFailureView } from './use-tailscale-machines'

type TailscaleMachineRowProps = {
  machine: TailscaleMachine
  paired: boolean
  defaultSshUser: string | null
  pairing: boolean
  disabled: boolean
  failure: TailscalePairFailureView | undefined
  onPair: (sshUser: string | undefined) => void
}

export function TailscaleMachineRow({
  machine,
  paired,
  defaultSshUser,
  pairing,
  disabled,
  failure,
  onPair
}: TailscaleMachineRowProps): React.JSX.Element {
  const t = useTranslate()
  const [sshUser, setSshUser] = useState(defaultSshUser ?? '')
  const canPair = machine.orcaRunning && !paired
  // ~/.ssh/config already names a user for this machine, so the field is only for the rest.
  const asksForUser = canPair && machine.sshUser === null
  const typedUser = sshUser.trim()
  const userValid = !asksForUser || isValidSshUser(typedUser)
  const submit = (): void => {
    if (!disabled && userValid) {
      onPair(asksForUser ? typedUser : undefined)
    }
  }

  const primaryAction = paired ? (
    <ServerRowTag>{t('auto.components.settings.tailscaleMachines.paired', 'Paired')}</ServerRowTag>
  ) : canPair ? (
    <div className="flex items-center gap-2">
      {asksForUser ? (
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="shrink-0">
            {t('auto.components.settings.tailscaleMachines.sshUser', 'SSH user')}
          </span>
          <Input
            density="compact"
            className="w-28"
            value={sshUser}
            disabled={disabled}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-invalid={typedUser.length > 0 && !userValid}
            onChange={(event) => setSshUser(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                submit()
              }
            }}
          />
        </label>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="xs"
        disabled={disabled || !userValid}
        onClick={submit}
      >
        {pairing ? <LoadingSpinner className="size-3" /> : null}
        {pairing
          ? t('auto.components.settings.tailscaleMachines.pairing', 'Pairing…')
          : t('auto.components.settings.tailscaleMachines.pair', 'Pair')}
      </Button>
    </div>
  ) : null

  return (
    <ServerListRow
      name={machine.hostName}
      descriptor={tailscaleMachineOsLabel(machine.os, t)}
      meta={
        <span className="truncate">
          {machine.sshUser
            ? t(
                'auto.components.settings.tailscaleMachines.addressWithUser',
                '{{address}} · SSH as {{user}}',
                {
                  address: machine.ipv4,
                  user: machine.sshUser
                }
              )
            : machine.ipv4}
        </span>
      }
      status={
        machine.orcaRunning
          ? {
              label: t('auto.components.settings.tailscaleMachines.orcaRunning', 'Orca running'),
              tone: 'success'
            }
          : {
              label: t(
                'auto.components.settings.tailscaleMachines.orcaNotRunning',
                'Orca not running'
              ),
              tone: 'muted'
            }
      }
      primaryAction={primaryAction}
      stackPrimaryActionOnNarrow
      footer={
        failure ? (
          <p role="alert" className="text-xs text-destructive">
            {tailscalePairFailureLabel(failure.failure, failure.message, t)}
          </p>
        ) : null
      }
    />
  )
}
