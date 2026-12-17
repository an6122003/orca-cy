// The local socket remote-session bridges connect to. Each launch gets a random token naming its
// chat, so only a bridge Orca started can reach a session.

import { randomBytes } from 'node:crypto'
import { chmod } from 'node:fs/promises'
import { createServer, type Server, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { claudeRemoteApi } from './claude-remote-api'
import { readClaudeRemoteSessionSettings } from './claude-remote-details'
import { claudeRemoteBinding, saveClaudeRemoteBinding } from './claude-remote-registry'
import { ClaudeRemoteRelay } from './claude-remote-relay'

const HELLO_TIMEOUT_MS = 10_000

let listening: Promise<string> | null = null
const tokens = new Map<string, string>()
/** One live relay per chat: a newer bridge replaces an older one. */
const live = new Map<string, { socket: Socket; relay: ClaudeRemoteRelay }>()

function endpointPath(): string {
  const name = `orca-claude-remote-${process.pid}-${randomBytes(4).toString('hex')}`
  return process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : join(tmpdir(), `${name}.sock`)
}

function readHello(line: string): string | null {
  try {
    const hello: unknown = JSON.parse(line)
    return typeof hello === 'object' && hello !== null && 'token' in hello
      ? typeof hello.token === 'string'
        ? hello.token
        : null
      : null
  } catch {
    return null
  }
}

async function attach(
  socket: Socket,
  providerSessionId: string
): Promise<ClaudeRemoteRelay | null> {
  const binding = await claudeRemoteBinding(providerSessionId)
  if (!binding) {
    return null
  }
  const previous = live.get(providerSessionId)
  if (previous) {
    previous.relay.stop()
    previous.socket.destroy()
  }
  const api = claudeRemoteApi(binding.partition)
  const relay = new ClaudeRemoteRelay({
    providerSessionId,
    remoteId: binding.remoteId,
    api,
    readSettings: () => readClaudeRemoteSessionSettings(api, binding.remoteId),
    afterId: binding.lastEventId,
    workerSessionId: binding.workerSessionId,
    write: (frame) => {
      if (!socket.destroyed) {
        socket.write(`${JSON.stringify(frame)}\n`)
      }
    },
    onProgress: (lastEventId, workerSessionId) => {
      void saveClaudeRemoteBinding(providerSessionId, { ...binding, lastEventId, workerSessionId })
    }
  })
  live.set(providerSessionId, { socket, relay })
  socket.once('close', () => {
    relay.stop()
    if (live.get(providerSessionId)?.relay === relay) {
      live.delete(providerSessionId)
    }
  })
  return relay
}

function serve(socket: Socket): void {
  socket.setEncoding('utf8')
  socket.on('error', () => socket.destroy())
  const lines = createInterface({ input: socket, crlfDelay: Number.POSITIVE_INFINITY })
  const helloTimer = setTimeout(() => socket.destroy(), HELLO_TIMEOUT_MS)
  let relay: Promise<ClaudeRemoteRelay | null> | null = null
  lines.on('line', (line) => {
    if (!relay) {
      clearTimeout(helloTimer)
      const token = readHello(line)
      const providerSessionId = token ? tokens.get(token) : undefined
      if (!providerSessionId) {
        socket.destroy()
        return
      }
      relay = attach(socket, providerSessionId).then((attached) => {
        if (!attached) {
          socket.destroy()
          return null
        }
        attached.start()
        return attached
      })
      return
    }
    void relay.then((attached) => attached?.handleLine(line))
  })
  socket.once('close', () => clearTimeout(helloTimer))
}

/** The socket path bridges connect to, opened on first use. */
export function claudeRemoteRelayEndpoint(): Promise<string> {
  listening ??= new Promise<string>((resolve, reject) => {
    const path = endpointPath()
    const server: Server = createServer(serve)
    server.once('error', (error) => {
      listening = null
      reject(error)
    })
    server.listen(path, () => {
      server.unref()
      if (process.platform !== 'win32') {
        void chmod(path, 0o600).catch(() => undefined)
      }
      resolve(path)
    })
  })
  return listening
}

/** A token that lets one bridge serve the chat; it names the chat, never an account. */
export function issueClaudeRemoteToken(providerSessionId: string): string {
  const token = randomBytes(24).toString('hex')
  tokens.set(token, providerSessionId)
  return token
}

/** Whether a bridge is serving the chat now: its transcript must then stay as it is. */
export function claudeRemoteRelayIsLive(providerSessionId: string): boolean {
  return live.has(providerSessionId)
}
