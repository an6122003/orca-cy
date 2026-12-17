// Lists a Claude Desktop profile's cloud sessions with Claude Code's own picker: Orca runs
// `claude --teleport` as that profile's account in a hidden terminal, reads the rows off the
// screen and presses Esc, so nothing is pulled. It runs in an empty helper folder Orca owns: in a
// repository Claude lists only that repository's sessions. Orca never reads a login token.

import '../daemon/emulation/xterm-env-polyfill'
import { Terminal } from '@xterm/headless'
import { mkdir } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { getAppEnvironment, hasAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import type {
  ClaudeCloudSessionList,
  ClaudeDesktopProfileLogin
} from '../../shared/claude-desktop/claude-desktop-session-types'
import { resolveClaudeCommandAsync } from '../codex-cli/command'
import { CLAUDE_CLOUD_SYSTEM_PROFILE } from '../../shared/claude-remote/claude-remote-session-types'
import { spawnNodePtyFallback } from '../pty/rust-pty-host/node-pty-fallback'
import { resolveLoginShellEnvironment } from '../startup/shell-environment/login-shell-environment'
import { readTeleportScreen, screenMessage, trustMenuMoves } from './claude-cloud-sessions-screen'
import { readClaudeDesktopProfileNames } from './claude-desktop-profile-names'

const COLS = 220
const ROWS = 60
const TIMEOUT_MS = 40_000
const POLL_MS = 300
const CACHE_MS = 60_000
const DOWN = '\u001b[B'
const UP = '\u001b[A'
const MAX_TRUST_STEPS = 6
const ESC = '\u001b'

const cache = new Map<string, { at: number; list: Promise<ClaudeCloudSessionList> }>()

/** Claude Code's program and the arguments before its own; a Windows npm shim runs through cmd. */
async function claudeProgram(path: string | undefined): Promise<[string, string[]] | null> {
  const claude = await resolveClaudeCommandAsync({ pathEnv: path ?? null })
  if (!isAbsolute(claude)) {
    return null
  }
  return process.platform === 'win32' && /\.(cmd|bat)$/i.test(claude)
    ? [process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', claude]]
    : [claude, []]
}

function screenLines(term: Terminal): string[] {
  const buffer = term.buffer.active
  const lines: string[] = []
  for (let row = 0; row < buffer.length; row += 1) {
    lines.push(buffer.getLine(row)?.translateToString(true) ?? '')
  }
  return lines
}

export async function runClaudeTeleportPicker(
  login: ClaudeDesktopProfileLogin,
  trust: boolean,
  helperFolder: string
): Promise<ClaudeCloudSessionList> {
  const env: NodeJS.ProcessEnv = {
    ...(await resolveLoginShellEnvironment()),
    TERM: 'xterm-256color'
  }
  if (login.kind === 'config-dir') {
    env.CLAUDE_CONFIG_DIR = login.configDir
    delete env.CLAUDE_CODE_OAUTH_TOKEN
  }
  const claude = await claudeProgram(env.PATH)
  if (!claude) {
    return { status: 'error', message: 'Claude Code is not installed on this computer.' }
  }
  await mkdir(helperFolder, { recursive: true })
  const term = new Terminal({ cols: COLS, rows: ROWS, allowProposedApi: true })
  const child = await spawnNodePtyFallback(claude[0], [...claude[1], '--teleport'], {
    cols: COLS,
    rows: ROWS,
    cwd: helperFolder,
    env
  })
  let exited = false
  child.onData((data) => term.write(data))
  child.onExit(() => {
    exited = true
  })
  const started = Date.now()
  let trustAnswered = false
  let trustSteps = 0
  try {
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS))
      const lines = screenLines(term)
      const state = readTeleportScreen(lines)
      if (state?.status === 'needs-trust' && trust && !trustAnswered) {
        // The person pressed Trust in Orca: move to "Yes, I trust this folder" for the helper
        // folder, and press Enter only once the cursor is seen on it.
        trustSteps += 1
        if (trustSteps === 1) {
          // Seen for the first time: it may still be drawing and not yet taking keys.
          continue
        }
        const moves = trustMenuMoves(lines)
        if (moves === null || trustSteps > MAX_TRUST_STEPS) {
          return { status: 'error', message: 'Orca could not read Claude’s trust question.' }
        }
        if (moves === 0) {
          trustAnswered = true
          child.write('\r')
        } else {
          child.write((moves > 0 ? DOWN : UP).repeat(Math.abs(moves)))
        }
        continue
      }
      if (state && !(state.status === 'needs-trust' && trustAnswered)) {
        return state
      }
      if (exited || Date.now() - started > TIMEOUT_MS) {
        return { status: 'error', message: screenMessage(lines) }
      }
    }
  } finally {
    if (!exited) {
      child.write(ESC)
      setTimeout(() => {
        if (!exited) {
          child.kill()
        }
      }, 500)
    }
    term.dispose()
  }
}

/** The cloud sessions of one Claude Desktop profile, from its account's own picker. */
export async function listClaudeCloudSessions(
  profileId: string,
  options: { trust?: boolean; fresh?: boolean } = {}
): Promise<ClaudeCloudSessionList> {
  const dataRoot = hasAppEnvironment() ? getAppEnvironment().getPath('userData') : null
  if (!dataRoot) {
    return { status: 'error', message: 'Orca is still starting.' }
  }
  const login: ClaudeDesktopProfileLogin | undefined =
    profileId === CLAUDE_CLOUD_SYSTEM_PROFILE
      ? { kind: 'system-default' }
      : (await readClaudeDesktopProfileNames(dataRoot)).loginByProfileId[profileId]
  if (!login) {
    return {
      status: 'error',
      message: 'This profile’s account is not signed in to Claude Code on this computer.'
    }
  }
  const cached = cache.get(profileId)
  if (cached && !options.fresh && !options.trust && Date.now() - cached.at < CACHE_MS) {
    return cached.list
  }
  const list = runClaudeTeleportPicker(
    login,
    options.trust === true,
    join(dataRoot, 'claude-cloud-picker')
  ).catch((error: unknown): ClaudeCloudSessionList => ({
    status: 'error',
    message: error instanceof Error ? error.message : String(error)
  }))
  cache.set(profileId, { at: Date.now(), list })
  const result = await list
  if (result.status !== 'ok') {
    cache.delete(profileId)
  }
  return result
}
