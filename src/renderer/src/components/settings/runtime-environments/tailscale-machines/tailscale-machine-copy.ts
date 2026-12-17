import type { Translate } from '@/i18n/use-translate'
import type {
  TailscaleMachineList,
  TailscaleMachineOs,
  TailscaleMachinePairFailure
} from '../../../../../../shared/remote-runtime/tailscale-machines/tailscale-machine-contract'

export function tailscaleMachineOsLabel(os: TailscaleMachineOs, t: Translate): string {
  switch (os) {
    case 'linux':
      return t('auto.components.settings.tailscaleMachines.osLinux', 'Linux')
    case 'windows':
      return t('auto.components.settings.tailscaleMachines.osWindows', 'Windows')
    case 'macOS':
      return t('auto.components.settings.tailscaleMachines.osMac', 'macOS')
  }
}

/** The one line shown instead of a list; null when there is a list to show. */
export function tailscaleMachinesUnavailableLabel(
  list: TailscaleMachineList | null,
  t: Translate
): string | null {
  if (list === null) {
    return t(
      'auto.components.settings.tailscaleMachines.readFailed',
      'Orca couldn’t read the Tailscale machine list.'
    )
  }
  if (list.state === 'not-installed') {
    return t(
      'auto.components.settings.tailscaleMachines.notInstalled',
      'Tailscale isn’t installed on this computer.'
    )
  }
  if (list.state === 'not-running') {
    return t(
      'auto.components.settings.tailscaleMachines.notRunning',
      'Tailscale isn’t running on this computer.'
    )
  }
  return null
}

export function tailscalePairFailureLabel(
  failure: TailscaleMachinePairFailure,
  message: string | undefined,
  t: Translate
): string {
  switch (failure) {
    case 'machine-offline':
      return t(
        'auto.components.settings.tailscaleMachines.machineOffline',
        'That machine is no longer online in Tailscale. Refresh and try again.'
      )
    case 'needs-ssh-user':
      return t(
        'auto.components.settings.tailscaleMachines.needsSshUser',
        'Enter the SSH user for that machine.'
      )
    case 'ssh-missing':
      return t(
        'auto.components.settings.tailscaleMachines.sshMissing',
        'This computer has no ssh client. Pair with an access link instead.'
      )
    case 'ssh-login':
      return t(
        'auto.components.settings.tailscaleMachines.sshLogin',
        'Couldn’t log in over SSH. Add this computer’s SSH key on that machine, or pair with an access link instead.'
      )
    case 'ssh-host-key':
      return t(
        'auto.components.settings.tailscaleMachines.sshHostKey',
        'That machine’s SSH host key isn’t trusted here. Connect once with ssh in a terminal, then try again.'
      )
    case 'ssh-unreachable':
      return t(
        'auto.components.settings.tailscaleMachines.sshUnreachable',
        'Couldn’t reach SSH on that machine. Turn on its SSH server, or pair with an access link instead.'
      )
    case 'no-pairing-link':
      return t(
        'auto.components.settings.tailscaleMachines.noPairingLink',
        'Orca on that machine didn’t give a pairing link.'
      )
    case 'add-failed':
      return message
        ? t(
            'auto.components.settings.tailscaleMachines.addFailedWithReason',
            'Got a pairing link, but couldn’t add the server: {{reason}}',
            { reason: message }
          )
        : t(
            'auto.components.settings.tailscaleMachines.addFailed',
            'Got a pairing link, but couldn’t add the server.'
          )
  }
}
