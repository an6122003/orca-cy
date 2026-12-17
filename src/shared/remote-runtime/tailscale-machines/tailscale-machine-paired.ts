import type { PublicRuntimeAccessEndpoint } from '../host-catalog/runtime-environment-schemas'
import type { TailscaleMachine } from './tailscale-machine-contract'

function normalizeHost(host: string): string {
  return host
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '')
    .toLowerCase()
}

function endpointHost(endpoint: string): string | null {
  try {
    const host = new URL(endpoint).hostname
    return host ? normalizeHost(host) : null
  } catch {
    return null
  }
}

/** A saved server dials this machine when any of its endpoints names the machine's IP or MagicDNS name. */
export function isTailscaleMachinePaired(
  machine: Pick<TailscaleMachine, 'ipv4' | 'dnsName'>,
  environments: readonly { endpoints: readonly Pick<PublicRuntimeAccessEndpoint, 'endpoint'>[] }[]
): boolean {
  const names = new Set([normalizeHost(machine.ipv4)])
  if (machine.dnsName) {
    names.add(normalizeHost(machine.dnsName))
  }
  return environments.some((environment) =>
    environment.endpoints.some((entry) => {
      const host = endpointHost(entry.endpoint)
      return host !== null && names.has(host)
    })
  )
}
