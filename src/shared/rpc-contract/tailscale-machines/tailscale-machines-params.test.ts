import { describe, expect, it } from 'vitest'
import { TailscaleMachinesPairPhoneParams } from './tailscale-machines-params'

describe('TailscaleMachinesPairPhoneParams', () => {
  it('takes a machine id', () => {
    expect(TailscaleMachinesPairPhoneParams.parse({ machineId: 'nBuildBox1CNTRL' })).toEqual({
      machineId: 'nBuildBox1CNTRL'
    })
  })

  it('refuses a missing, empty or overlong id', () => {
    for (const params of [{}, { machineId: '' }, { machineId: 'n'.repeat(129) }, null]) {
      expect(TailscaleMachinesPairPhoneParams.safeParse(params).success).toBe(false)
    }
  })

  it('refuses an address or SSH user from the phone', () => {
    for (const extra of [{ address: '100.64.0.10' }, { sshUser: 'build' }, { mobile: false }]) {
      expect(
        TailscaleMachinesPairPhoneParams.safeParse({ machineId: 'nBuildBox1CNTRL', ...extra })
          .success
      ).toBe(false)
    }
  })
})
