import { describe, expect, it } from 'vitest'
import { isTailscaleMachinePaired } from './tailscale-machine-paired'

const machine = { ipv4: '100.101.7.8', dnsName: 'build-box.example-tail.ts.net' }

function savedServer(...endpoints: string[]) {
  return { endpoints: endpoints.map((endpoint) => ({ endpoint })) }
}

describe('isTailscaleMachinePaired', () => {
  it('matches a saved endpoint on the machine IP or MagicDNS name, in any spelling', () => {
    expect(isTailscaleMachinePaired(machine, [savedServer('ws://100.101.7.8:6768')])).toBe(true)
    expect(
      isTailscaleMachinePaired(machine, [savedServer('wss://BUILD-BOX.example-tail.ts.net.:443')])
    ).toBe(true)
    // Any endpoint counts, not only the first.
    expect(
      isTailscaleMachinePaired(machine, [
        savedServer('ws://192.168.1.20:6768', 'ws://100.101.7.8:6768')
      ])
    ).toBe(true)
  })

  it('does not match other hosts, IP prefixes or unparsable endpoints', () => {
    expect(
      isTailscaleMachinePaired(machine, [
        savedServer('ws://100.101.7.80:6768'),
        savedServer('ws://build-box:6768'),
        savedServer('not a url'),
        savedServer()
      ])
    ).toBe(false)
    expect(isTailscaleMachinePaired({ ...machine, dnsName: null }, [])).toBe(false)
  })
})
