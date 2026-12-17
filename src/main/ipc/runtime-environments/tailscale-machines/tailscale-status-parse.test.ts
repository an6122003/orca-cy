import { describe, expect, it } from 'vitest'
import { normalizeMagicDnsName, parseTailscaleStatus } from './tailscale-status-parse'

function peer(fields: Record<string, unknown>): Record<string, unknown> {
  return {
    ID: 'n1',
    HostName: 'build-box',
    DNSName: 'build-box.example-tail.ts.net.',
    OS: 'linux',
    Online: true,
    TailscaleIPs: ['100.101.7.8', 'fd7a:115c:a1e0::1'],
    PublicKey: 'nodekey:secret',
    ...fields
  }
}

function status(peers: Record<string, unknown>[], backendState = 'Running'): string {
  return JSON.stringify({
    BackendState: backendState,
    Self: { ID: 'self', HostName: 'this-mac', OS: 'macOS', Online: true },
    Peer: Object.fromEntries(peers.map((entry, index) => [`nodekey:${index}`, entry]))
  })
}

describe('parseTailscaleStatus', () => {
  it('keeps online desktop peers with their first tailnet IPv4, sorted by name', () => {
    const read = parseTailscaleStatus(
      status([
        peer({
          ID: 'w',
          HostName: 'Win-Desk',
          DNSName: 'win-desk.example-tail.ts.net.',
          OS: 'windows',
          TailscaleIPs: ['fd7a:115c:a1e0::2', '100.70.0.9']
        }),
        peer({ ID: 'm', HostName: 'studio', OS: 'macOS', DNSName: '' }),
        peer({ ID: 'l', HostName: 'build-box' })
      ])
    )
    expect(read).toEqual({
      running: true,
      peers: [
        {
          id: 'l',
          hostName: 'build-box',
          dnsName: 'build-box.example-tail.ts.net',
          os: 'linux',
          ipv4: '100.101.7.8'
        },
        { id: 'm', hostName: 'studio', dnsName: null, os: 'macOS', ipv4: '100.101.7.8' },
        {
          id: 'w',
          hostName: 'Win-Desk',
          dnsName: 'win-desk.example-tail.ts.net',
          os: 'windows',
          ipv4: '100.70.0.9'
        }
      ]
    })
  })

  it('drops offline peers, phones, other systems, peers without a tailnet IPv4 and malformed peers', () => {
    const read = parseTailscaleStatus(
      status([
        peer({ Online: false }),
        peer({ OS: 'iOS' }),
        peer({ OS: 'android' }),
        peer({ OS: 'freebsd' }),
        peer({ TailscaleIPs: ['192.168.1.20', 'fd7a:115c:a1e0::1'] }),
        peer({ TailscaleIPs: null }),
        peer({ HostName: 42 }),
        peer({ Online: undefined })
      ])
    )
    expect(read).toEqual({ running: true, peers: [] })
  })

  it('reports a stopped, logged-out or unreadable Tailscale as not running', () => {
    expect(parseTailscaleStatus(status([peer({})], 'Stopped'))).toEqual({ running: false })
    expect(parseTailscaleStatus(status([peer({})], 'NeedsLogin'))).toEqual({ running: false })
    expect(parseTailscaleStatus('failed to connect to local tailscaled')).toEqual({
      running: false
    })
    expect(parseTailscaleStatus('{"Peer":{}}')).toEqual({ running: false })
    expect(parseTailscaleStatus('{"BackendState":"Running","Peer":null}')).toEqual({
      running: true,
      peers: []
    })
  })
})

describe('normalizeMagicDnsName', () => {
  it('accepts only *.ts.net DNS names, without the trailing dot', () => {
    expect(normalizeMagicDnsName('Build-Box.example-tail.ts.net.')).toBe(
      'build-box.example-tail.ts.net'
    )
    expect(normalizeMagicDnsName('build-box.example.com')).toBeNull()
    expect(normalizeMagicDnsName('-oProxyCommand=x.ts.net')).toBeNull()
    expect(normalizeMagicDnsName('a b.ts.net')).toBeNull()
    expect(normalizeMagicDnsName('')).toBeNull()
    expect(normalizeMagicDnsName(undefined)).toBeNull()
  })
})
