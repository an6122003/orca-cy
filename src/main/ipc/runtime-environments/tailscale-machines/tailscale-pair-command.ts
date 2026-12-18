import { ORCA_CY_PRODUCT_NAME } from '../../../../shared/fork/orca-cy-identity'
import { isTailnetIPv4Address } from '../../../../shared/network/tailnet-address'
import type {
  TailscaleMachineOs,
  TailscaleMachinePairFailure
} from '../../../../shared/remote-runtime/tailscale-machines/tailscale-machine-contract'
import { isValidSshUser } from '../../../../shared/remote-runtime/tailscale-machines/tailscale-ssh-user-name'

/** The user ~/.ssh/config sets: `ssh -G` prints the local account when nothing does. */
export function configuredSshUser(
  resolvedUser: string | undefined,
  localUser: string | null
): string | null {
  if (!resolvedUser || !isValidSshUser(resolvedUser)) {
    return null
  }
  return localUser !== null && resolvedUser.toLowerCase() === localUser.toLowerCase()
    ? null
    : resolvedUser
}

export type RemotePairCommandOptions = {
  /** A phone pairing offer (`--mobile`) instead of an access link for another Orca. */
  mobile?: boolean
}

/** The command the machine's login shell runs; `address` must be a validated tailnet IPv4. */
export function remotePairCommand(
  os: TailscaleMachineOs,
  address: string,
  options: RemotePairCommandOptions = {}
): string {
  // The address is interpolated into a remote shell line, so nothing but a tailnet IPv4 passes.
  if (!isTailnetIPv4Address(address)) {
    throw new Error('Pairing needs a Tailscale IPv4 address.')
  }
  // Never --relay: the phone dials the machine's tailnet address directly.
  const pair = `pair${options.mobile ? ' --mobile' : ''} --address ${address}`
  switch (os) {
    case 'linux':
      return `sh -lc 'PATH="$HOME/.local/bin:/opt/orca-server/bin:$PATH"; orca-ide ${pair} || orca ${pair}'`
    case 'windows':
      // Win32-OpenSSH runs commands through cmd.exe by default.
      return `"%LOCALAPPDATA%\\Programs\\orca\\resources\\bin\\orca.exe" ${pair} || orca ${pair}`
    case 'macOS':
      return `sh -lc '"/Applications/${ORCA_CY_PRODUCT_NAME}.app/Contents/Resources/bin/orca" ${pair} || orca ${pair}'`
  }
}

// URL query characters only, so quotes, colour codes and line ends stay out of the link.
const PAIRING_LINK_RE = /orca:\/\/pair\?[\w.~%=&+/-]+/i

/** The first access link in `orca pair` output; it is a credential, so callers never log it. */
export function extractPairingLink(stdout: string): string | null {
  return PAIRING_LINK_RE.exec(stdout)?.[0] ?? null
}

/** Removes every copy of the link and its code from text bound for logs or the renderer. */
export function redactPairingLink(text: string, link: string): string {
  const secrets = [link]
  const code = link.slice(link.indexOf('?') + 1)
  if (code.length >= 8) {
    secrets.push(code)
  }
  let redacted = text
  for (const secret of secrets) {
    redacted = redacted.split(secret).join('[redacted]')
  }
  return redacted
}

/** OpenSSH exits 255 for its own failures; the stderr wording says which. */
export function classifySshFailure(
  stderr: string
): Extract<TailscaleMachinePairFailure, 'ssh-login' | 'ssh-host-key' | 'ssh-unreachable'> {
  if (/host key verification failed|remote host identification has changed/i.test(stderr)) {
    return 'ssh-host-key'
  }
  if (
    /permission denied|too many authentication failures|no more authentication methods/i.test(
      stderr
    )
  ) {
    return 'ssh-login'
  }
  return 'ssh-unreachable'
}
