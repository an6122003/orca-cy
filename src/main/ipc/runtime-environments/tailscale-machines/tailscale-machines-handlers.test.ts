import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { userInfo } from 'node:os'
import { runProcess } from '@orca/process-host'
import type { ProcessResult, ProcessSpec } from '@orca/process-host/process-spec'
import {
  resolveWithSshG,
  type SshResolvedConfig
} from '../../../ssh/config/ssh-g-config-resolution'
import { verifyAndAddRuntimeEnvironmentFromPairingCode } from '../pairing/runtime-environment-pairing-verification'
import { publishVerifiedPairing } from '../pairing/runtime-environment-verified-pairing-publish'
import { listTailscaleMachines, pairTailscaleMachine } from './tailscale-machines-handlers'

vi.mock('@orca/process-host', () => ({ runProcess: vi.fn() }))
vi.mock('../../../ssh/system-transport/system-ssh-binary', () => ({
  findSystemSshAsync: async () => '/usr/bin/ssh'
}))
vi.mock('../../../ssh/config/ssh-g-config-resolution', () => ({
  SSH_G_STDIO: 'pipe',
  resolveWithSshG: vi.fn()
}))
vi.mock('./orca-port-probe', () => ({
  probeOrcaPort: vi.fn(async (address: string) => address === '100.101.7.8')
}))
vi.mock('../pairing/runtime-environment-pairing-verification', () => ({
  verifyAndAddRuntimeEnvironmentFromPairingCode: vi.fn()
}))
vi.mock('../pairing/runtime-environment-verified-pairing-publish', () => ({
  publishVerifiedPairing: vi.fn()
}))

const LINK = 'orca://pair?code=eyJ2IjoyLCJzZWNyZXQiOiJ0b2tlbi1zaG91bGQtbm90LWxlYWsifQ'
const CODE = LINK.slice(LINK.indexOf('?') + 1)
const STATUS = JSON.stringify({
  BackendState: 'Running',
  Peer: {
    a: {
      ID: 'box',
      HostName: 'build-box',
      DNSName: 'build-box.example-tail.ts.net.',
      OS: 'linux',
      Online: true,
      TailscaleIPs: ['100.101.7.8']
    },
    b: {
      ID: 'desk',
      HostName: 'win-desk',
      OS: 'windows',
      Online: true,
      TailscaleIPs: ['100.70.0.9']
    }
  }
})
const options = { getUserDataPath: () => '/tmp/orca-test', invalidateTransport: vi.fn() }

function sshConfig(user: string): SshResolvedConfig {
  return {
    hostname: 'unused',
    user,
    port: 22,
    identityFile: [],
    identitiesOnly: false,
    forwardAgent: false,
    proxyUseFdpass: false,
    controlMaster: 'no',
    controlPersist: 'no',
    userKnownHostsFiles: [],
    globalKnownHostsFiles: [],
    strictHostKeyChecking: 'ask',
    hashKnownHosts: false,
    updateHostKeys: 'no'
  }
}

function result(fields: Partial<ProcessResult>): ProcessResult {
  return { code: 0, signal: null, stdout: '', stderr: '', timedOut: false, ...fields }
}

function answerProcesses(ssh: Partial<ProcessResult>): ProcessSpec[] {
  const specs: ProcessSpec[] = []
  vi.mocked(runProcess).mockImplementation(async (spec) => {
    specs.push(spec)
    return spec.program === '/usr/bin/ssh' ? result(ssh) : result({ stdout: STATUS })
  })
  return specs
}

let logged: unknown[][]

beforeEach(() => {
  vi.clearAllMocks()
  logged = []
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(args))
  }
  vi.mocked(resolveWithSshG).mockResolvedValue(null)
})

afterEach(() => {
  vi.restoreAllMocks()
  // Nothing the feature logs may carry the access link.
  expect(JSON.stringify(logged)).not.toContain(CODE)
})

describe('listTailscaleMachines', () => {
  it('marks where Orca answers and reads the SSH user only for those machines', async () => {
    answerProcesses({})
    // `ssh -G` prints the local account for the IP, as when no Host block names a user.
    vi.mocked(resolveWithSshG).mockImplementation(async (host) =>
      sshConfig(host === 'build-box.example-tail.ts.net' ? 'deploy' : userInfo().username)
    )
    const list = await listTailscaleMachines()
    expect(list).toMatchObject({
      state: 'ready',
      machines: [
        { id: 'box', orcaRunning: true, sshUser: 'deploy' },
        { id: 'desk', orcaRunning: false, sshUser: null }
      ]
    })
    expect(resolveWithSshG).not.toHaveBeenCalledWith('100.70.0.9')
  })
})

describe('pairTailscaleMachine', () => {
  it('dials the machine from the tailnet list with argv, BatchMode and the typed user', async () => {
    const specs = answerProcesses({ stdout: `Access link:\n${LINK}\n` })
    vi.mocked(verifyAndAddRuntimeEnvironmentFromPairingCode).mockResolvedValue({
      ok: false,
      kind: 'host-unreachable',
      message: `Cannot use ${LINK} (code ${CODE}).`
    })
    const paired = await pairTailscaleMachine(options, { machineId: 'box', sshUser: 'an' })

    const ssh = specs.find((spec) => spec.program === '/usr/bin/ssh')
    expect(ssh?.args).toEqual([
      '-o',
      'BatchMode=yes',
      '-o',
      'ConnectTimeout=8',
      '-o',
      'ControlMaster=no',
      '-T',
      '-l',
      'an',
      '--',
      '100.101.7.8',
      expect.stringContaining('orca-ide pair --address 100.101.7.8')
    ])
    expect(verifyAndAddRuntimeEnvironmentFromPairingCode).toHaveBeenCalledWith('/tmp/orca-test', {
      name: 'build-box',
      pairingCode: LINK
    })
    // The renderer gets a failure without the link or its code.
    expect(paired).toEqual({
      ok: false,
      failure: 'add-failed',
      message: 'Cannot use [redacted] (code [redacted]).'
    })
    expect(publishVerifiedPairing).not.toHaveBeenCalled()
  })

  it('reports SSH failures without echoing output, even when stdout or stderr hold a link fragment', async () => {
    // OpenSSH's default `ask` would refuse a first login in BatchMode, so it becomes accept-new.
    vi.mocked(resolveWithSshG).mockResolvedValue(sshConfig(userInfo().username))
    const specs = answerProcesses({
      code: 255,
      stderr: `an@100.101.7.8: Permission denied (publickey). ${CODE}`
    })
    expect(await pairTailscaleMachine(options, { machineId: 'box', sshUser: 'an' })).toEqual({
      ok: false,
      failure: 'ssh-login'
    })
    expect(specs.find((spec) => spec.program === '/usr/bin/ssh')?.args).toContain(
      'StrictHostKeyChecking=accept-new'
    )
    answerProcesses({ code: 127, stdout: 'orca: command not found' })
    expect(await pairTailscaleMachine(options, { machineId: 'box', sshUser: 'an' })).toEqual({
      ok: false,
      failure: 'no-pairing-link'
    })
  })

  it('needs a user when ~/.ssh/config names none, and refuses machines not on the tailnet', async () => {
    const specs = answerProcesses({ stdout: LINK })
    expect(await pairTailscaleMachine(options, { machineId: 'box' })).toEqual({
      ok: false,
      failure: 'needs-ssh-user'
    })
    expect(await pairTailscaleMachine(options, { machineId: 'gone', sshUser: 'an' })).toEqual({
      ok: false,
      failure: 'machine-offline'
    })
    expect(specs.some((spec) => spec.program === '/usr/bin/ssh')).toBe(false)
  })
})
