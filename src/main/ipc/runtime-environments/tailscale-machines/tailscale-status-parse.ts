import { z } from 'zod'
import { lazyZodSchema } from '../../../../shared/schema/lazy-zod-schema'
import { isTailnetIPv4Address } from '../../../../shared/network/tailnet-address'
import type { TailscaleMachineOs } from '../../../../shared/remote-runtime/tailscale-machines/tailscale-machine-contract'

/** One peer from `tailscale status --json`, before the Orca and SSH checks. */
export type TailscalePeer = {
  id: string
  hostName: string
  dnsName: string | null
  os: TailscaleMachineOs
  ipv4: string
}

export type TailscaleStatusRead = { running: false } | { running: true; peers: TailscalePeer[] }

const StatusSchema = lazyZodSchema(() =>
  z.object({
    BackendState: z.string(),
    Peer: z.record(z.string(), z.unknown()).nullish()
  })
)

const PeerSchema = lazyZodSchema(() =>
  z.object({
    ID: z.string().min(1).max(128),
    HostName: z.string().min(1).max(253),
    DNSName: z.string().max(253).nullish(),
    OS: z.string(),
    Online: z.boolean().nullish(),
    TailscaleIPs: z.array(z.string()).nullish()
  })
)

const OS_BY_TAILSCALE_NAME: Record<string, TailscaleMachineOs> = {
  linux: 'linux',
  windows: 'windows',
  macos: 'macOS'
}

const HOST_NAME_ORDER = new Intl.Collator(undefined, { sensitivity: 'base' })

// Letters, digits, hyphens and dots only: the name may reach ssh as a destination.
const MAGIC_DNS_NAME_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+ts\.net$/i

export function normalizeMagicDnsName(value: string | null | undefined): string | null {
  const name = value?.trim().replace(/\.$/, '').toLowerCase()
  return name && name.length <= 253 && MAGIC_DNS_NAME_RE.test(name) ? name : null
}

function parsePeer(raw: unknown): TailscalePeer | null {
  const parsed = PeerSchema.safeParse(raw)
  if (!parsed.success || parsed.data.Online !== true) {
    return null
  }
  // Phones, tablets and other systems can't host Orca.
  const os = OS_BY_TAILSCALE_NAME[parsed.data.OS.toLowerCase()]
  const ipv4 = parsed.data.TailscaleIPs?.find(isTailnetIPv4Address)
  if (!os || !ipv4) {
    return null
  }
  return {
    id: parsed.data.ID,
    hostName: parsed.data.HostName,
    dnsName: normalizeMagicDnsName(parsed.data.DNSName),
    os,
    ipv4
  }
}

/** Online peers that could run Orca, sorted by name; `Self` is never in `Peer`. */
export function parseTailscaleStatus(stdout: string): TailscaleStatusRead {
  let json: unknown
  try {
    json = JSON.parse(stdout)
  } catch {
    return { running: false }
  }
  const status = StatusSchema.safeParse(json)
  if (!status.success || status.data.BackendState !== 'Running') {
    return { running: false }
  }
  const peers = Object.values(status.data.Peer ?? {})
    .map(parsePeer)
    .filter((peer): peer is TailscalePeer => peer !== null)
    .sort((left, right) => HOST_NAME_ORDER.compare(left.hostName, right.hostName))
  return { running: true, peers }
}
