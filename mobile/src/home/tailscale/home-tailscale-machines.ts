import { isTailscaleMachinePaired } from '../../../../src/shared/remote-runtime/tailscale-machines/tailscale-machine-paired'
import type { Translate } from '../../i18n/mobile-i18n'
import type { HomeTailscaleMachine, HomeTailscalePairFailure } from './tailscale-machine-operations'

/** Why a Pair tap stopped on the phone's side: the computer's own failures, or no answer. */
export type HomeTailscalePairProblem = HomeTailscalePairFailure | 'timed-out' | 'offline' | 'failed'

/** The machines Home offers: none this phone already reaches by its tailnet address or MagicDNS name,
 *  which also leaves out the computer that reported them when the phone dials it over Tailscale. */
export function unpairedTailscaleMachines(
  machines: readonly HomeTailscaleMachine[],
  savedHosts: readonly { endpoint: string }[]
): HomeTailscaleMachine[] {
  const saved = savedHosts.map((host) => ({ endpoints: [{ endpoint: host.endpoint }] }))
  return machines.filter((machine) => !isTailscaleMachinePaired(machine, saved))
}

/** The first computer, in order, whose read gives a Tailscale list; the ones after it aren't asked. */
export async function firstTailscaleReport<Host>(
  hosts: readonly Host[],
  read: (host: Host) => Promise<readonly HomeTailscaleMachine[] | null>
): Promise<{ host: Host; machines: readonly HomeTailscaleMachine[] } | null> {
  for (const host of hosts) {
    const machines = await read(host)
    if (machines) {
      return { host, machines }
    }
  }
  return null
}

export function tailscaleMachineOsLabel(os: HomeTailscaleMachine['os'], t: Translate): string {
  switch (os) {
    case 'linux':
      return t('home.tailscaleMachines.osLinux', 'Linux')
    case 'windows':
      return t('home.tailscaleMachines.osWindows', 'Windows')
    case 'macOS':
      return t('home.tailscaleMachines.osMac', 'macOS')
  }
}

/** One plain line for a row that couldn't get its pairing link; `computer` is the one that tried. */
export function tailscalePairProblemMessage(
  problem: HomeTailscalePairProblem,
  computer: string,
  t: Translate
): string {
  const named = { computer }
  switch (problem) {
    case 'no-tailscale':
      return t(
        'home.tailscaleMachines.noTailscale',
        'Tailscale isn’t running on {{computer}}.',
        named
      )
    case 'machine-offline':
      return t('home.tailscaleMachines.machineOffline', 'This machine left Tailscale. Try again.')
    case 'needs-ssh-user':
      return t(
        'home.tailscaleMachines.needsSshUser',
        'No SSH user for this machine. Pair it from Settings on {{computer}}.',
        named
      )
    case 'ssh-missing':
      return t('home.tailscaleMachines.sshMissing', '{{computer}} has no ssh client.', named)
    case 'ssh-login':
      return t(
        'home.tailscaleMachines.sshLogin',
        'SSH login failed. Add {{computer}}’s SSH key on this machine.',
        named
      )
    case 'ssh-host-key':
      return t(
        'home.tailscaleMachines.sshHostKey',
        '{{computer}} doesn’t trust this machine’s SSH key yet. Connect once with ssh there.',
        named
      )
    case 'ssh-unreachable':
      return t(
        'home.tailscaleMachines.sshUnreachable',
        'Couldn’t reach SSH on this machine, or it took too long.'
      )
    case 'no-pairing-link':
      return t(
        'home.tailscaleMachines.noPairingLink',
        'Couldn’t find Orca on this machine, or it gave no pairing link.'
      )
    case 'busy':
      return t(
        'home.tailscaleMachines.busy',
        '{{computer}} is pairing another machine. Try again in a moment.',
        named
      )
    case 'timed-out':
      return t(
        'home.tailscaleMachines.timedOut',
        '{{computer}} took too long to answer. Try again.',
        named
      )
    case 'offline':
      return t('home.tailscaleMachines.offline', '{{computer}} is offline.', named)
    case 'failed':
      return t('home.tailscaleMachines.failed', 'Couldn’t get a pairing link. Try again.')
  }
}
