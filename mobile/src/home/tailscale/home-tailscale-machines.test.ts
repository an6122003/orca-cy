import { describe, expect, it, vi } from 'vitest'
import type { Translate } from '../../i18n/mobile-i18n'
import {
  firstTailscaleReport,
  tailscalePairProblemMessage,
  unpairedTailscaleMachines,
  type HomeTailscalePairProblem
} from './home-tailscale-machines'
import type { HomeTailscaleMachine } from './tailscale-machine-operations'

function machine(fields: Partial<HomeTailscaleMachine>): HomeTailscaleMachine {
  return {
    id: 'nBuildBox',
    hostName: 'build-box',
    dnsName: 'build-box.example-tail.ts.net',
    os: 'linux',
    ipv4: '100.64.0.10',
    orcaRunning: true,
    ...fields
  }
}

const buildBox = machine({})
const winDesk = machine({
  id: 'nWinDesk',
  hostName: 'win-desk',
  dnsName: null,
  os: 'windows',
  ipv4: '100.64.0.11',
  orcaRunning: false
})
const macMini = machine({
  id: 'nMacMini',
  hostName: 'mac-mini',
  dnsName: 'mac-mini.example-tail.ts.net',
  os: 'macOS',
  ipv4: '100.64.0.12'
})

describe('unpairedTailscaleMachines', () => {
  it('keeps every machine when the phone pairs none of them', () => {
    expect(
      unpairedTailscaleMachines([buildBox, winDesk], [{ endpoint: 'ws://192.168.1.20:6768' }])
    ).toEqual([buildBox, winDesk])
  })

  it('hides machines saved by their tailnet IPv4 or MagicDNS name', () => {
    expect(
      unpairedTailscaleMachines(
        [buildBox, winDesk, macMini],
        [
          { endpoint: 'ws://100.64.0.11:6768' },
          { endpoint: 'wss://MAC-MINI.example-tail.ts.net.:443' }
        ]
      )
    ).toEqual([buildBox])
  })

  it('hides the reporting computer when the phone reaches it over Tailscale', () => {
    // The reporting computer's own saved endpoint is one of the saved hosts.
    expect(unpairedTailscaleMachines([buildBox], [{ endpoint: 'ws://100.64.0.10:6768' }])).toEqual(
      []
    )
  })

  it('does not match a longer address or an unreadable endpoint', () => {
    expect(
      unpairedTailscaleMachines(
        [buildBox],
        [{ endpoint: 'ws://100.64.0.100:6768' }, { endpoint: 'not a url' }]
      )
    ).toEqual([buildBox])
  })
})

describe('firstTailscaleReport', () => {
  it('takes the first computer, in order, that lists machines and asks no more', async () => {
    const read = vi.fn(async (host: string) =>
      host === 'mac' ? null : host === 'linux-server' ? [buildBox] : [winDesk]
    )
    expect(await firstTailscaleReport(['mac', 'linux-server', 'pc'], read)).toEqual({
      host: 'linux-server',
      machines: [buildBox]
    })
    expect(read.mock.calls.map(([host]) => host)).toEqual(['mac', 'linux-server'])
  })

  it('reports nothing when no computer lists machines', async () => {
    expect(await firstTailscaleReport(['mac'], async () => null)).toBeNull()
    expect(await firstTailscaleReport([], async () => [buildBox])).toBeNull()
  })
})

describe('tailscalePairProblemMessage', () => {
  const t: Translate = (_key, fallback, options) =>
    fallback.replace('{{computer}}', String(options?.computer ?? ''))

  it('gives each problem one plain line naming the computer that tried', () => {
    const problems: HomeTailscalePairProblem[] = [
      'machine-offline',
      'needs-ssh-user',
      'ssh-missing',
      'ssh-login',
      'ssh-host-key',
      'ssh-unreachable',
      'no-pairing-link',
      'no-tailscale',
      'busy',
      'timed-out',
      'offline',
      'failed'
    ]
    const lines = problems.map((problem) => tailscalePairProblemMessage(problem, 'build-box', t))
    expect(new Set(lines).size).toBe(problems.length)
    for (const line of lines) {
      expect(line).not.toMatch(/\{\{|orca:\/\//)
    }
    expect(tailscalePairProblemMessage('ssh-login', 'build-box', t)).toBe(
      'SSH login failed. Add build-box’s SSH key on this machine.'
    )
  })
})
