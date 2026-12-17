import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runProcess } from '@orca/process-host'
import type { ProcessResult, ProcessSpec } from '@orca/process-host/process-spec'
import { resolveWithSshG } from '../../../ssh/config/ssh-g-config-resolution'
import { redactPairingLink } from './tailscale-pair-command'
import {
  listTailscaleMachinesForPhone,
  pairTailscaleMachineForPhone
} from './tailscale-phone-pairing'

vi.mock('node:os', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  userInfo: () => ({ username: 'build' })
}))
vi.mock('@orca/process-host', () => ({ runProcess: vi.fn() }))
vi.mock('../../../ssh/system-transport/system-ssh-binary', () => ({
  findSystemSshAsync: async () => '/usr/bin/ssh'
}))
vi.mock('../../../ssh/config/ssh-g-config-resolution', () => ({
  SSH_G_STDIO: 'pipe',
  resolveWithSshG: vi.fn()
}))
vi.mock('./orca-port-probe', () => ({
  probeOrcaPort: vi.fn(async (address: string) => address === '100.64.0.10')
}))

const LINK = 'orca://pair?code=eyJ2IjoyLCJzZWNyZXQiOiJwaG9uZS1vZmZlci1zaG91bGQtbm90LWxlYWsifQ'
const CODE = LINK.slice(LINK.indexOf('?') + 1)
const STATUS = JSON.stringify({
  BackendState: 'Running',
  Peer: {
    a: {
      ID: 'nBuildBox',
      HostName: 'build-box',
      DNSName: 'build-box.example-tail.ts.net.',
      OS: 'linux',
      Online: true,
      TailscaleIPs: ['100.64.0.10']
    },
    b: {
      ID: 'nWinDesk',
      HostName: 'win-desk',
      OS: 'windows',
      Online: true,
      TailscaleIPs: ['100.64.0.11']
    }
  }
})

function result(fields: Partial<ProcessResult>): ProcessResult {
  return { code: 0, signal: null, stdout: '', stderr: '', timedOut: false, ...fields }
}

function answerProcesses(ssh: Partial<ProcessResult>, status = STATUS): ProcessSpec[] {
  const specs: ProcessSpec[] = []
  vi.mocked(runProcess).mockImplementation(async (spec) => {
    specs.push(spec)
    return spec.program === '/usr/bin/ssh' ? result(ssh) : result({ stdout: status })
  })
  return specs
}

const sshSpecs = (specs: ProcessSpec[]) => specs.filter((spec) => spec.program === '/usr/bin/ssh')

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
  // Nothing the feature logs may carry the pairing link.
  expect(JSON.stringify(logged)).not.toContain(CODE)
})

describe('listTailscaleMachinesForPhone', () => {
  it('lists the peers with where Orca answers, and no SSH user', async () => {
    answerProcesses({})
    const list = await listTailscaleMachinesForPhone()
    expect(list).toEqual({
      state: 'ready',
      machines: [
        {
          id: 'nBuildBox',
          hostName: 'build-box',
          dnsName: 'build-box.example-tail.ts.net',
          os: 'linux',
          ipv4: '100.64.0.10',
          orcaRunning: true
        },
        {
          id: 'nWinDesk',
          hostName: 'win-desk',
          dnsName: null,
          os: 'windows',
          ipv4: '100.64.0.11',
          orcaRunning: false
        }
      ]
    })
    expect(resolveWithSshG).not.toHaveBeenCalled()
  })

  it('says when Tailscale is stopped', async () => {
    answerProcesses({}, JSON.stringify({ BackendState: 'Stopped' }))
    expect(await listTailscaleMachinesForPhone()).toEqual({ state: 'not-running' })
  })
})

describe('pairTailscaleMachineForPhone', () => {
  it('asks the machine for a phone offer at its own tailnet address and returns the link', async () => {
    const specs = answerProcesses({
      stdout: `Scan with Orca Mobile (Pair), or paste this link:\n${LINK}\n`
    })
    expect(await pairTailscaleMachineForPhone('nBuildBox')).toEqual({ ok: true, pairingLink: LINK })
    const [ssh] = sshSpecs(specs)
    const remoteCommand = ssh?.args?.at(-1) ?? ''
    expect(remoteCommand).toContain('pair --mobile --address 100.64.0.10')
    expect(remoteCommand).not.toContain('--relay')
    // The host's own account when ~/.ssh/config names no user.
    expect(ssh?.args).toEqual(expect.arrayContaining(['-l', 'build', '100.64.0.10']))
  })

  it('names no machine it cannot find again, and needs Tailscale running', async () => {
    answerProcesses({ stdout: LINK })
    expect(await pairTailscaleMachineForPhone('nGone')).toEqual({
      ok: false,
      failure: 'machine-offline'
    })
    answerProcesses({ stdout: LINK }, JSON.stringify({ BackendState: 'NeedsLogin' }))
    expect(await pairTailscaleMachineForPhone('nBuildBox')).toEqual({
      ok: false,
      failure: 'no-tailscale'
    })
  })

  it('names SSH and Orca failures without the remote output', async () => {
    answerProcesses({ code: 255, stderr: 'build@100.64.0.10: Permission denied (publickey).' })
    expect(await pairTailscaleMachineForPhone('nBuildBox')).toEqual({
      ok: false,
      failure: 'ssh-login'
    })
    answerProcesses({ code: 255, stderr: 'Host key verification failed.' })
    expect(await pairTailscaleMachineForPhone('nBuildBox')).toEqual({
      ok: false,
      failure: 'ssh-host-key'
    })
    answerProcesses({ code: 127, stderr: 'orca: command not found' })
    expect(await pairTailscaleMachineForPhone('nBuildBox')).toEqual({
      ok: false,
      failure: 'no-pairing-link'
    })
    answerProcesses({ code: null, timedOut: true })
    expect(await pairTailscaleMachineForPhone('nBuildBox')).toEqual({
      ok: false,
      failure: 'ssh-unreachable'
    })
  })

  it('pairs one machine at a time on this host', async () => {
    let finishSsh: (value: ProcessResult) => void = () => {}
    let sshStarted: () => void = () => {}
    const started = new Promise<void>((resolve) => {
      sshStarted = resolve
    })
    vi.mocked(runProcess).mockImplementation(async (spec) => {
      if (spec.program !== '/usr/bin/ssh') {
        return result({ stdout: STATUS })
      }
      sshStarted()
      return new Promise<ProcessResult>((resolve) => {
        finishSsh = resolve
      })
    })
    const first = pairTailscaleMachineForPhone('nBuildBox')
    await started
    expect(await pairTailscaleMachineForPhone('nWinDesk')).toEqual({ ok: false, failure: 'busy' })
    finishSsh(result({ stdout: LINK }))
    expect(await first).toEqual({ ok: true, pairingLink: LINK })
    // Free again once the first one settles.
    answerProcesses({ stdout: LINK })
    expect(await pairTailscaleMachineForPhone('nWinDesk')).toEqual({
      ok: true,
      pairingLink: LINK
    })
  })
})

describe('redactPairingLink', () => {
  it('keeps a phone link out of diagnostics', () => {
    expect(redactPairingLink(`ssh printed ${LINK} and ${CODE}`, LINK)).toBe(
      'ssh printed [redacted] and [redacted]'
    )
  })
})
