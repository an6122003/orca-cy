// `orca claude-remote-bridge`: Orca runs it in place of `claude` for a session that runs on
// another computer. It accepts Claude Code's flags and pipes the stream-json chat to Orca, which
// relays it to claude.ai; it reads no account and needs no `claude` on this computer.

import { connect } from 'node:net'
import {
  CLAUDE_REMOTE_BRIDGE_VERSION,
  CLAUDE_REMOTE_ENDPOINT_ENV,
  CLAUDE_REMOTE_TOKEN_ENV
} from '../../shared/claude-remote/claude-remote-session-types'

export async function runClaudeRemoteBridge(argv: readonly string[]): Promise<void> {
  if (argv.includes('--version') || argv.includes('-v')) {
    process.stdout.write(`${CLAUDE_REMOTE_BRIDGE_VERSION} (Claude Code)\n`)
    return
  }
  const endpoint = process.env[CLAUDE_REMOTE_ENDPOINT_ENV]
  const token = process.env[CLAUDE_REMOTE_TOKEN_ENV]
  if (!endpoint || !token) {
    process.stderr.write('orca claude-remote-bridge runs only inside an Orca chat.\n')
    process.exitCode = 2
    return
  }
  await new Promise<void>((resolve) => {
    const socket = connect(endpoint)
    socket.once('connect', () => {
      socket.write(`${JSON.stringify({ token })}\n`)
      process.stdin.pipe(socket)
      socket.pipe(process.stdout)
    })
    socket.once('error', (error) => {
      process.stderr.write(`Could not reach Orca: ${error.message}\n`)
      process.exitCode = 1
      resolve()
    })
    socket.once('close', () => resolve())
    process.once('SIGTERM', () => {
      socket.destroy()
      resolve()
    })
  })
  // An open stdin would keep the process alive after the chat's link closed.
  process.exit()
}
