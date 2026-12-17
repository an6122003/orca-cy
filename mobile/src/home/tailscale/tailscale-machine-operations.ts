import * as z from 'zod'
import { bindDeferredRpcOperation, defineRpcOperation } from '../../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../../transport/rpc/rpc-operation-result-reader'

// A computer's Tailscale machines and a phone pairing link for one (tailscale-phone-pairing-contract.ts).

const machineSchema = z.object({
  id: z.string(),
  hostName: z.string(),
  dnsName: z.string().nullable(),
  os: z.enum(['linux', 'windows', 'macOS']),
  ipv4: z.string(),
  orcaRunning: z.boolean()
})

const listSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('not-installed') }),
  z.object({ state: z.literal('not-running') }),
  z.object({ state: z.literal('ready'), machines: z.array(machineSchema) })
])

const pairFailureSchema = z.enum([
  'machine-offline',
  'needs-ssh-user',
  'ssh-missing',
  'ssh-login',
  'ssh-host-key',
  'ssh-unreachable',
  'no-pairing-link',
  'no-tailscale',
  'busy'
])

const pairSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), pairingLink: z.string() }),
  // A failure a newer computer names that this phone doesn't know still reads as a failure.
  z.object({ ok: z.literal(false), failure: pairFailureSchema.catch('no-pairing-link') })
])

export type HomeTailscaleMachine = z.infer<typeof machineSchema>
export type HomeTailscalePairFailure = z.infer<typeof pairFailureSchema>

export const tailscaleMachinesListRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'tailscaleMachines.home-list',
    method: 'tailscaleMachines.list',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('tailscale-machines', listSchema)
  })
)

export const tailscaleMachinePairPhoneWrite = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'tailscaleMachines.home-pair-phone',
    method: 'tailscaleMachines.pairPhone',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('tailscale-pair-phone', pairSchema)
  })
)
