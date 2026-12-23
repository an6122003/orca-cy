import { basename } from 'node:path'
import { shell } from 'electron'
import { runProcess } from '@orca/process-host'
import {
  CLAUDE_SESSION_ID_PATTERN,
  DEFAULT_CLAUDE_DESKTOP_PROFILE_ID
} from '../../shared/claude-desktop/claude-desktop-session-types'
import { CLAUDE_CLOUD_SYSTEM_PROFILE } from '../../shared/claude-remote/claude-remote-session-types'
import { claudeRemoteBinding } from '../claude-remote/claude-remote-registry'
import { claudeDesktopProfileLabel } from './claude-desktop-session-index'

export type RunningClaudeDesktop = { pid: number; profileId: string }

const DESKTOP_EXECUTABLE = /^\S.*?\/Claude\.app\/Contents\/MacOS\/Claude(?: (.*))?$/
const USER_DATA_DIR = /(?:^| )--user-data-dir=(.+?)(?= --| -psn_|$)/

/** Desktop's main processes from `ps -o pid=,command=`: one per profile, named by its data folder. */
export function runningClaudeDesktopsFromPs(output: string): RunningClaudeDesktop[] {
  const out: RunningClaudeDesktop[] = []
  for (const line of output.split('\n')) {
    const row = /^\s*(\d+)\s+(.+)$/.exec(line)
    const command = row?.[2] ? DESKTOP_EXECUTABLE.exec(row[2]) : null
    if (!row || !command) {
      continue
    }
    const args = command[1] ?? ''
    if (args.includes('--type=')) {
      continue
    }
    const dataDir = USER_DATA_DIR.exec(args)?.[1]?.replace(/\/+$/, '')
    out.push({
      pid: Number(row[1]),
      profileId: dataDir ? basename(dataDir) : DEFAULT_CLAUDE_DESKTOP_PROFILE_ID
    })
  }
  return out
}

async function listRunningClaudeDesktops(): Promise<RunningClaudeDesktop[]> {
  const uid = process.getuid?.()
  const result = await runProcess({
    program: '/bin/ps',
    args: ['-ww', ...(uid === undefined ? ['-x'] : ['-U', String(uid)]), '-o', 'pid=,command='],
    timeoutMs: 10_000,
    maxOutputBytes: 8 * 1024 * 1024
  })
  if (result.code !== 0) {
    throw new Error(`Could not list running apps: ${result.stderr.trim() || result.code}`)
  }
  return runningClaudeDesktopsFromPs(result.stdout)
}

// LaunchServices hands a claude:// link to any one running Desktop, so with two profiles open
// the link goes straight to the chosen profile's process as a "get URL" Apple Event.
const SEND_URL_TO_PROCESS = `ObjC.import('Foundation')
function run(argv) {
  const target = $.NSAppleEventDescriptor.descriptorWithProcessIdentifier(Number(argv[0]))
  const event = $.NSAppleEventDescriptor.appleEventWithEventClassEventIDTargetDescriptorReturnIDTransactionID(0x4755524c, 0x4755524c, target, -1, 0)
  event.setParamDescriptorForKeyword($.NSAppleEventDescriptor.descriptorWithString(argv[1]), 0x2d2d2d2d)
  const error = $()
  if (event.sendEventWithOptionsTimeoutError(0x3, 30, error).isNil()) {
    throw new Error('apple-event ' + ObjC.unwrap(error.code))
  }
  return 'sent'
}`

// errAEEventNotPermitted: macOS asked once whether Orca may control Claude, and the answer was no.
const NOT_PERMITTED = /apple-event -1743\b/

async function sendUrlToProcess(pid: number, url: string, label: string): Promise<void> {
  const result = await runProcess({
    program: '/usr/bin/osascript',
    args: ['-l', 'JavaScript', '-e', SEND_URL_TO_PROCESS, String(pid), url],
    // macOS may first ask the person whether Orca may control Claude.
    timeoutMs: 120_000
  })
  if (result.code === 0) {
    return
  }
  if (NOT_PERMITTED.test(result.stderr)) {
    throw new Error(
      `Orca may not open sessions in ${label}. Allow Orca to control Claude in System Settings > Privacy & Security > Automation.`
    )
  }
  throw new Error(
    `Could not reach ${label}: ${result.timedOut ? 'timed out' : result.stderr.trim().split('\n')[0]}`
  )
}

const DESKTOP_RECORD_ID = /^local_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** claude.ai's id for a cloud session, in either of its spellings. */
const CLOUD_SESSION_ID = /^(?:cse|session)_([A-Za-z0-9]+)$/

/** The link that opens a session in Desktop: its own record's page when the profile already lists
 *  it (the link Desktop itself hands out), a cloud session's page, else the resume link, which adds
 *  the Claude Code session to the profile's sidebar once. */
export function claudeDesktopSessionUrl(sessionId: string, desktopId?: string): string {
  const cloudId = CLOUD_SESSION_ID.exec(sessionId)?.[1]
  if (cloudId) {
    return `claude://claude.ai/epitaxy/session_${cloudId}`
  }
  if (desktopId && DESKTOP_RECORD_ID.test(desktopId)) {
    return `claude://claude.ai/epitaxy/${desktopId}`
  }
  if (!CLAUDE_SESSION_ID_PATTERN.test(sessionId)) {
    throw new Error('Not a Claude Code session id')
  }
  return `claude://resume?session=${sessionId}`
}

/** Opens a session in one Desktop profile. Desktop refuses a session that is mid-turn elsewhere,
 *  so callers offer it once a turn ends. */
export async function openClaudeSessionInDesktop(
  sessionId: string,
  options: { background: boolean; profileId?: string; desktopId?: string }
): Promise<void> {
  // A cloud session's chat here is Orca's own copy: Desktop opens the session itself.
  const cloud = await claudeRemoteBinding(sessionId)
  const url = claudeDesktopSessionUrl(cloud?.remoteId ?? sessionId, options.desktopId)
  const profileId =
    options.profileId && options.profileId !== CLAUDE_CLOUD_SYSTEM_PROFILE
      ? options.profileId
      : DEFAULT_CLAUDE_DESKTOP_PROFILE_ID
  const label = claudeDesktopProfileLabel(profileId)
  const running = process.platform === 'darwin' ? await listRunningClaudeDesktops() : []
  const target = running.find((entry) => entry.profileId === profileId)
  const others = running.some((entry) => entry.profileId !== profileId)
  if (target && others) {
    await sendUrlToProcess(target.pid, url, label)
    return
  }
  if (!target && (others || profileId !== DEFAULT_CLAUDE_DESKTOP_PROFILE_ID)) {
    throw new Error(`Open ${label} first, then try again.`)
  }
  await shell.openExternal(url, { activate: !options.background })
}
