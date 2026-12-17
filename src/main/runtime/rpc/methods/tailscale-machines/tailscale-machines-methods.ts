// A phone's Home lists this host's Tailscale machines and pairs one through it, as Settings → Remote
// Orca Servers does here; the pairing link goes to the phone's own confirm screen, never to a log.

import { defineMethod } from '../../core'
import { TailscaleMachinesPairPhoneParams } from '../../../../../shared/rpc-contract/tailscale-machines/tailscale-machines-params'
import {
  TAILSCALE_MACHINES_LIST_METHOD,
  TAILSCALE_MACHINES_PAIR_PHONE_METHOD
} from '../../../../../shared/remote-runtime/tailscale-machines/tailscale-phone-pairing-contract'
import {
  listTailscaleMachinesForPhone,
  pairTailscaleMachineForPhone
} from '../../../../ipc/runtime-environments/tailscale-machines/tailscale-phone-pairing'

export const TAILSCALE_MACHINE_METHODS = [
  defineMethod({
    name: TAILSCALE_MACHINES_LIST_METHOD,
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async () => listTailscaleMachinesForPhone()
  }),
  defineMethod({
    name: TAILSCALE_MACHINES_PAIR_PHONE_METHOD,
    // Runs ssh with this host's keys, as its SSH connections do.
    permission: 'host-admin',
    share: 'not-shared',
    params: TailscaleMachinesPairPhoneParams,
    handler: async (params) => pairTailscaleMachineForPhone(params.machineId)
  })
] as const
