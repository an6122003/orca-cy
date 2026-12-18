import { describe, expect, it } from 'vitest'
import { isValidSshUser } from '../../../../shared/remote-runtime/tailscale-machines/tailscale-ssh-user-name'
import {
  classifySshFailure,
  configuredSshUser,
  extractPairingLink,
  redactPairingLink,
  remotePairCommand
} from './tailscale-pair-command'

const LINK = 'orca://pair?code=eyJ2IjoyLCJlbmRwb2ludCI6IndzOi8vMTAwLjEwMS43Ljg6Njc2OCJ9_abc-123'

describe('remotePairCommand', () => {
  it('runs the platform CLI with the address, falling back to orca on PATH', () => {
    expect(remotePairCommand('linux', '100.101.7.8')).toBe(
      `sh -lc 'PATH="$HOME/.local/bin:/opt/orca-server/bin:$PATH"; orca-ide pair --address 100.101.7.8 || orca pair --address 100.101.7.8'`
    )
    expect(remotePairCommand('windows', '100.101.7.8')).toBe(
      '"%LOCALAPPDATA%\\Programs\\orca\\resources\\bin\\orca.exe" pair --address 100.101.7.8 || orca pair --address 100.101.7.8'
    )
    expect(remotePairCommand('macOS', '100.101.7.8')).toBe(
      `sh -lc '"/Applications/Orca Cy.app/Contents/Resources/bin/orca" pair --address 100.101.7.8 || orca pair --address 100.101.7.8'`
    )
  })

  it('asks for a phone offer with --mobile in the same shapes, and never --relay', () => {
    expect(remotePairCommand('linux', '100.64.0.10', { mobile: true })).toBe(
      `sh -lc 'PATH="$HOME/.local/bin:/opt/orca-server/bin:$PATH"; orca-ide pair --mobile --address 100.64.0.10 || orca pair --mobile --address 100.64.0.10'`
    )
    expect(remotePairCommand('windows', '100.64.0.10', { mobile: true })).toBe(
      '"%LOCALAPPDATA%\\Programs\\orca\\resources\\bin\\orca.exe" pair --mobile --address 100.64.0.10 || orca pair --mobile --address 100.64.0.10'
    )
    expect(remotePairCommand('macOS', '100.64.0.10', { mobile: true })).toBe(
      `sh -lc '"/Applications/Orca Cy.app/Contents/Resources/bin/orca" pair --mobile --address 100.64.0.10 || orca pair --mobile --address 100.64.0.10'`
    )
    for (const os of ['linux', 'windows', 'macOS'] as const) {
      expect(remotePairCommand(os, '100.64.0.10', { mobile: true })).not.toContain('--relay')
      expect(remotePairCommand(os, '100.64.0.10', { mobile: false })).toBe(
        remotePairCommand(os, '100.64.0.10')
      )
    }
  })

  it('refuses anything but a tailnet IPv4, since it lands in a remote shell line', () => {
    for (const address of [
      '192.168.1.20',
      '100.128.0.1',
      "100.101.7.8'; rm -rf ~; '",
      '100.101.7.8 && whoami',
      'build-box.example-tail.ts.net',
      ''
    ]) {
      expect(() => remotePairCommand('linux', address)).toThrow()
      expect(() => remotePairCommand('linux', address, { mobile: true })).toThrow()
    }
  })
})

describe('extractPairingLink', () => {
  it('takes the first link from mixed, coloured or CRLF output', () => {
    expect(extractPairingLink(`Access link for another Orca:\r\n${LINK}\r\n`)).toBe(LINK)
    expect(extractPairingLink(`\u001b[1m${LINK}\u001b[0m`)).toBe(LINK)
    expect(extractPairingLink(`"${LINK}" then orca://pair?code=second`)).toBe(LINK)
  })

  it('takes the link after the QR code that `orca pair --mobile` prints', () => {
    const qr = ['█▀▀▀▀▀█ ▄▀▄ █▀▀▀▀▀█', '█ ███ █ ▀█▀ █ ███ █', '▀▀▀▀▀▀▀ ▀ ▀ ▀▀▀▀▀▀▀'].join('\n')
    const stdout = `${qr}\n\nScan with Orca Mobile (Pair), or paste this link:\n${LINK}\n\nThe client will connect to ws://100.64.0.10:6768.\n`
    expect(extractPairingLink(stdout)).toBe(LINK)
  })

  it('finds nothing without a pairing link', () => {
    expect(extractPairingLink('orca: command not found')).toBeNull()
    expect(extractPairingLink('orca://pairing?code=abc')).toBeNull()
    expect(extractPairingLink('')).toBeNull()
  })
})

describe('redactPairingLink', () => {
  it('removes the link and its bare code from text', () => {
    const code = LINK.slice(LINK.indexOf('?') + 1)
    const redacted = redactPairingLink(`Cannot use ${LINK}; payload ${code}.`, LINK)
    expect(redacted).not.toContain(LINK)
    expect(redacted).not.toContain(code)
    expect(redacted).toBe('Cannot use [redacted]; payload [redacted].')
  })
})

describe('SSH user rules', () => {
  it('accepts plain account names only', () => {
    for (const user of ['an', 'build_bot', 'Jane.Doe', 'ci-1', '_svc']) {
      expect(isValidSshUser(user)).toBe(true)
    }
    for (const user of [
      '',
      '-oProxyCommand=x',
      'a b',
      'root@host',
      'DOMAIN\\user',
      'x;id',
      'a'.repeat(65)
    ]) {
      expect(isValidSshUser(user)).toBe(false)
    }
  })

  it('treats the ssh -G user as configured only when it differs from the local account', () => {
    expect(configuredSshUser('deploy', 'an')).toBe('deploy')
    expect(configuredSshUser('an', 'an')).toBeNull()
    expect(configuredSshUser('AN', 'an')).toBeNull()
    expect(configuredSshUser(undefined, 'an')).toBeNull()
    expect(configuredSshUser('corp\\an', 'an')).toBeNull()
    expect(configuredSshUser('deploy', null)).toBe('deploy')
  })
})

describe('classifySshFailure', () => {
  it('names login, host key and reachability failures', () => {
    expect(classifySshFailure('an@100.101.7.8: Permission denied (publickey).')).toBe('ssh-login')
    expect(classifySshFailure('Host key verification failed.')).toBe('ssh-host-key')
    expect(classifySshFailure('@@@ WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED! @@@')).toBe(
      'ssh-host-key'
    )
    expect(classifySshFailure('ssh: connect to host 100.101.7.8 port 22: Connection refused')).toBe(
      'ssh-unreachable'
    )
    expect(
      classifySshFailure('ssh: connect to host 100.101.7.8 port 22: Operation timed out')
    ).toBe('ssh-unreachable')
  })
})
