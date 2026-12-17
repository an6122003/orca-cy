import type { TailscaleMachine, TailscaleMachinePairFailure } from './tailscale-machine-contract'

/** Hosts with it answer the two methods below for a phone; an older host has neither. */
export const TAILSCALE_MACHINES_PHONE_RUNTIME_CAPABILITY =
  'tailscale-machines.phone-pair.v1' as const

export const TAILSCALE_MACHINES_LIST_METHOD = 'tailscaleMachines.list' as const
export const TAILSCALE_MACHINES_PAIR_PHONE_METHOD = 'tailscaleMachines.pairPhone' as const

/** A tailnet peer as a phone sees it: no SSH user, node key or link. */
export type TailscalePhoneMachine = Omit<TailscaleMachine, 'sshUser'>

export type TailscalePhoneMachineList =
  | { state: 'not-installed' }
  | { state: 'not-running' }
  | { state: 'ready'; machines: TailscalePhoneMachine[] }

export type TailscalePhonePairFailure =
  | Exclude<TailscaleMachinePairFailure, 'add-failed'>
  /** Tailscale isn't installed or running on the host the phone asked. */
  | 'no-tailscale'
  /** The host is already pairing a machine for a phone. */
  | 'busy'

export type TailscalePhonePairResult =
  /** `pairingLink` is a credential: an orca://pair link for this phone, never logged. */
  { ok: true; pairingLink: string } | { ok: false; failure: TailscalePhonePairFailure }
