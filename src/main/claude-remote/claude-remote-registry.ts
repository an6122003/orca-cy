// Which Orca chats are remote sessions, kept in Orca's data folder so a chat stays one after a
// restart. Each remote session maps to a fixed Claude session id, so opening it again reuses its
// chat and transcript; once that chat is deleted, the next copy's id takes over.

import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { getAppEnvironment, hasAppEnvironment } from '../../shared/app-lifecycle/app-environment'

export type ClaudeRemoteBinding = {
  /** claude.ai's session id (`session_…`). */
  remoteId: string
  /** The Orca browser profile signed in to claude.ai as the session's account. */
  partition: string
  title: string
  /** The last event the transcript or the chat has; the relay reads on from here. */
  lastEventId: string | null
  /** The session id the remote Claude Code stamps on its messages. */
  workerSessionId: string | null
}

const FILE = 'claude-remote-sessions.json'
let loaded: Promise<Map<string, ClaudeRemoteBinding>> | null = null
let saving: Promise<void> = Promise.resolve()

function registryPath(): string | null {
  return hasAppEnvironment() ? join(getAppEnvironment().getPath('userData'), FILE) : null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readBinding(raw: unknown): ClaudeRemoteBinding | null {
  if (!isRecord(raw) || typeof raw.remoteId !== 'string' || typeof raw.partition !== 'string') {
    return null
  }
  return {
    remoteId: raw.remoteId,
    partition: raw.partition,
    title: typeof raw.title === 'string' ? raw.title : '',
    lastEventId: typeof raw.lastEventId === 'string' ? raw.lastEventId : null,
    workerSessionId: typeof raw.workerSessionId === 'string' ? raw.workerSessionId : null
  }
}

async function bindings(): Promise<Map<string, ClaudeRemoteBinding>> {
  loaded ??= (async () => {
    const path = registryPath()
    const map = new Map<string, ClaudeRemoteBinding>()
    if (!path) {
      return map
    }
    try {
      const parsed: unknown = JSON.parse(await readFile(path, 'utf8'))
      for (const [id, raw] of Object.entries(isRecord(parsed) ? parsed : {})) {
        const binding = readBinding(raw)
        if (binding) {
          map.set(id, binding)
        }
      }
    } catch {
      // No remote sessions yet.
    }
    return map
  })()
  return loaded
}

/** The Claude session id Orca gives a remote session: a UUID made from claude.ai's id and which
 *  copy of it this is (0 first, one more for each chat of it deleted). */
export function claudeRemoteProviderSessionId(remoteId: string, copy = 0): string {
  const seed =
    copy > 0 ? `orca-claude-remote:${remoteId}:${copy}` : `orca-claude-remote:${remoteId}`
  const hex = createHash('sha256').update(seed).digest('hex')
  const variant = ((Number.parseInt(hex[16] ?? '0', 16) & 0x3) | 0x8).toString(16)
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

export async function claudeRemoteBinding(
  providerSessionId: string
): Promise<ClaudeRemoteBinding | null> {
  return (await bindings()).get(providerSessionId) ?? null
}

/** Every remote session known here, by its Claude session id. */
export async function claudeRemoteBindings(): Promise<[string, ClaudeRemoteBinding][]> {
  return [...(await bindings()).entries()]
}

/** Lets Orca reach a session given to a bot that was never opened as a chat here. */
export async function rememberClaudeRemoteSession(session: {
  remoteId: string
  partition: string
  title: string
}): Promise<void> {
  const id = claudeRemoteProviderSessionId(session.remoteId)
  if (!(await claudeRemoteBinding(id))) {
    await saveClaudeRemoteBinding(id, { ...session, lastEventId: null, workerSessionId: null })
  }
}

export async function saveClaudeRemoteBinding(
  providerSessionId: string,
  binding: ClaudeRemoteBinding
): Promise<void> {
  const map = await bindings()
  map.set(providerSessionId, binding)
  const path = registryPath()
  if (!path) {
    return
  }
  const content = JSON.stringify(Object.fromEntries(map), null, 2)
  saving = saving
    .catch(() => undefined)
    .then(async () => {
      await mkdir(dirname(path), { recursive: true })
      await writeFile(`${path}.tmp`, content, 'utf8')
      await rename(`${path}.tmp`, path)
    })
  await saving
}
