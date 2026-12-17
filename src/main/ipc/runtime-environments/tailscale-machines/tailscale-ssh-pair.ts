import { userInfo } from 'node:os'
import { runProcess } from '@orca/process-host'
import type {
  TailscaleMachineOs,
  TailscaleMachinePairFailure
} from '../../../../shared/remote-runtime/tailscale-machines/tailscale-machine-contract'
import { resolveWithSshG, SSH_G_STDIO } from '../../../ssh/config/ssh-g-config-resolution'
import { findSystemSshAsync } from '../../../ssh/system-transport/system-ssh-binary'
import {
  classifySshFailure,
  configuredSshUser,
  extractPairingLink,
  remotePairCommand
} from './tailscale-pair-command'

const PAIR_TIMEOUT_MS = 45_000

export type SshLogin = {
  /** The IP or MagicDNS name whose ~/.ssh/config block applies. */
  destination: string
  /** Set only when ~/.ssh/config names one. */
  user: string | null
  /** OpenSSH's default `ask` would refuse an unknown host in BatchMode; a stricter config stays. */
  acceptNewHostKey: boolean
}

export type RemotePairingLink =
  | { ok: true; link: string }
  | {
      ok: false
      failure: Extract<
        TailscaleMachinePairFailure,
        'ssh-missing' | 'ssh-login' | 'ssh-host-key' | 'ssh-unreachable' | 'no-pairing-link'
      >
    }

export function localAccountName(): string | null {
  try {
    return userInfo().username || null
  } catch {
    return null
  }
}

/** The IP's ~/.ssh/config block first, then the MagicDNS name's, as the person may have written either. */
export async function resolveSshLogin(machine: {
  ipv4: string
  dnsName: string | null
}): Promise<SshLogin> {
  const local = localAccountName()
  let fallback: SshLogin | null = null
  for (const destination of [machine.ipv4, ...(machine.dnsName ? [machine.dnsName] : [])]) {
    const config = await resolveWithSshG(destination)
    const login: SshLogin = {
      destination,
      user: configuredSshUser(config?.user, local),
      acceptNewHostKey: config?.strictHostKeyChecking === 'ask'
    }
    if (login.user) {
      return login
    }
    fallback ??= login
  }
  return fallback ?? { destination: machine.ipv4, user: null, acceptNewHostKey: false }
}

export function buildPairSshArgs(
  login: Pick<SshLogin, 'destination' | 'acceptNewHostKey'>,
  user: string,
  remoteCommand: string
): string[] {
  return [
    '-o',
    'BatchMode=yes',
    '-o',
    'ConnectTimeout=8',
    // A new ControlPersist master would outlive ssh and hold its output pipes open.
    '-o',
    'ControlMaster=no',
    ...(login.acceptNewHostKey ? ['-o', 'StrictHostKeyChecking=accept-new'] : []),
    '-T',
    '-l',
    user,
    '--',
    login.destination,
    remoteCommand
  ]
}

/** Runs `orca pair` on the machine over the system ssh; the link never reaches a log or error. */
export async function fetchPairingLinkOverSsh(args: {
  login: SshLogin
  user: string
  os: TailscaleMachineOs
  address: string
  /** Asks for a phone pairing offer rather than an access link. */
  mobile?: boolean
}): Promise<RemotePairingLink> {
  const ssh = await findSystemSshAsync()
  if (!ssh) {
    return { ok: false, failure: 'ssh-missing' }
  }
  let result: Awaited<ReturnType<typeof runProcess>>
  try {
    result = await runProcess({
      program: ssh,
      args: buildPairSshArgs(
        args.login,
        args.user,
        remotePairCommand(args.os, args.address, { mobile: args.mobile })
      ),
      stdio: SSH_G_STDIO,
      timeoutMs: PAIR_TIMEOUT_MS,
      maxOutputBytes: 256 * 1024
    })
  } catch {
    return { ok: false, failure: 'ssh-missing' }
  }
  const link = extractPairingLink(result.stdout)
  if (link) {
    return { ok: true, link }
  }
  if (result.timedOut) {
    return { ok: false, failure: 'ssh-unreachable' }
  }
  return result.code === 255
    ? { ok: false, failure: classifySshFailure(result.stderr) }
    : { ok: false, failure: 'no-pairing-link' }
}
