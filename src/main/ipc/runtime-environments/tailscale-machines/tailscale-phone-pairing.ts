import type {
  TailscalePhoneMachineList,
  TailscalePhonePairResult
} from '../../../../shared/remote-runtime/tailscale-machines/tailscale-phone-pairing-contract'
import { isValidSshUser } from '../../../../shared/remote-runtime/tailscale-machines/tailscale-ssh-user-name'
import { probeOrcaPort } from './orca-port-probe'
import { readTailscaleStatus } from './tailscale-cli-status'
import { fetchPairingLinkOverSsh, localAccountName, resolveSshLogin } from './tailscale-ssh-pair'

/** This host's online tailnet peers and whether Orca answers on each, for a phone's Home. */
export async function listTailscaleMachinesForPhone(): Promise<TailscalePhoneMachineList> {
  const status = await readTailscaleStatus()
  if (!status.installed) {
    return { state: 'not-installed' }
  }
  if (!status.running) {
    return { state: 'not-running' }
  }
  const machines = await Promise.all(
    status.peers.map(async (peer) => ({ ...peer, orcaRunning: await probeOrcaPort(peer.ipv4) }))
  )
  return { state: 'ready', machines }
}

// One SSH pairing at a time on this host, whichever phone asks.
let pairing = false

/** Asks the machine's Orca, over SSH, for a pairing offer for a phone and returns its link. */
export async function pairTailscaleMachineForPhone(
  machineId: string
): Promise<TailscalePhonePairResult> {
  if (pairing) {
    return { ok: false, failure: 'busy' }
  }
  pairing = true
  try {
    return await fetchPhonePairingLink(machineId)
  } finally {
    pairing = false
  }
}

async function fetchPhonePairingLink(machineId: string): Promise<TailscalePhonePairResult> {
  // Re-read the tailnet: the phone names a machine, never the address ssh dials.
  const status = await readTailscaleStatus()
  if (!status.installed || !status.running) {
    return { ok: false, failure: 'no-tailscale' }
  }
  const peer = status.peers.find((candidate) => candidate.id === machineId)
  if (!peer) {
    return { ok: false, failure: 'machine-offline' }
  }
  const login = await resolveSshLogin(peer)
  // As Settings fills in: ~/.ssh/config's user for the machine, else this account's name.
  const local = localAccountName()
  const user = login.user ?? (local && isValidSshUser(local) ? local : null)
  if (!user) {
    return { ok: false, failure: 'needs-ssh-user' }
  }
  const remote = await fetchPairingLinkOverSsh({
    login,
    user,
    os: peer.os,
    address: peer.ipv4,
    mobile: true
  })
  return remote.ok ? { ok: true, pairingLink: remote.link } : remote
}
