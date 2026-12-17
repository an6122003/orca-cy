import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'
import type { Bot } from '../../shared/bot-types'
import {
  CLAUDE_SESSION_ID_PATTERN,
  type ClaudeDesktopIndex
} from '../../shared/claude-desktop/claude-desktop-session-types'
import { fileOrcaWorkspaceSessionsInDesktop } from '../claude-desktop/claude-desktop-project-folder'
import { archiveClaudeDesktopSession } from '../claude-desktop/claude-desktop-archive'
import { listClaudeCloudSessions } from '../claude-desktop/claude-cloud-sessions'
import { prepareClaudeRemoteSession } from '../claude-remote/claude-remote-open'
import { claudeRemoteApi } from '../claude-remote/claude-remote-api'
import { listClaudeRemoteSessionDetails } from '../claude-remote/claude-remote-details'
import { CLAUDE_REMOTE_PROGRESS_CHANNEL } from '../../shared/claude-remote/claude-remote-session-types'
import { readClaudeDesktopIndex } from '../claude-desktop/claude-desktop-session-index'
import { readClaudeDesktopProfileNames } from '../claude-desktop/claude-desktop-profile-names'
import { openClaudeSessionInDesktop } from '../claude-desktop/claude-desktop-open-session'
import { openSessionInApp } from '../session-links/open-session-in-app'
import { botHomeFolder } from '../bots/bot-home'
import { listBotFolders, listBotSessionIds, setBotSessionAttached } from '../bots/bot-session-links'

export type SessionLinksStore = { getBots?: () => Bot[] }

function record(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' ? { ...raw } : {}
}

function text(raw: Record<string, unknown>, key: string): string | null {
  const value = raw[key]
  return typeof value === 'string' && value.length > 0 ? value : null
}

// Desktop writes a session's record a moment after it takes it, so filing it under its project is
// tried a few times.
const FILE_UNDER_PROJECT_DELAYS_MS = [2_000, 6_000, 15_000]

function fileUnderProjectSoon(sessionId: string): void {
  const attempt = (index: number): void => {
    const delay = FILE_UNDER_PROJECT_DELAYS_MS[index]
    if (delay === undefined) {
      return
    }
    setTimeout(() => {
      void fileOrcaWorkspaceSessionsInDesktop(sessionId)
        .catch(() => 0)
        .then((changed) => {
          if (changed === 0) {
            attempt(index + 1)
          }
        })
    }, delay).unref?.()
  }
  attempt(0)
}

/** Claude Desktop's sidebar and the bots' attached sessions, for the left sidebar's Sessions list. */
export function registerSessionLinksHandlers(
  store: SessionLinksStore,
  ipc: IpcHandleRegistrar
): void {
  let filedOnce = false
  ipc.handle('sessionLinks:getClaudeDesktopIndex', (): Promise<ClaudeDesktopIndex> => {
    // Chats added to Desktop by an earlier Orca move under their project once per launch.
    if (!filedOnce) {
      filedOnce = true
      void fileOrcaWorkspaceSessionsInDesktop().catch(() => undefined)
    }
    return readClaudeDesktopIndex()
  })

  ipc.handle('sessionLinks:getClaudeDesktopProfileNames', () => readClaudeDesktopProfileNames())

  ipc.handle('sessionLinks:openInClaudeDesktop', async (_event, rawArgs?: unknown) => {
    const args = record(rawArgs)
    const sessionId = text(args, 'sessionId')
    if (!sessionId) {
      throw new Error('sessionId is required')
    }
    await openClaudeSessionInDesktop(sessionId, {
      background: args.background === true,
      profileId: text(args, 'profileId') ?? undefined,
      desktopId: text(args, 'desktopId') ?? undefined
    })
    fileUnderProjectSoon(sessionId)
  })

  ipc.handle('sessionLinks:openInApp', async (_event, rawArgs?: unknown) => {
    const args = record(rawArgs)
    const app = text(args, 'app')
    const sessionId = text(args, 'sessionId')
    if ((app !== 'codex' && app !== 'antigravity') || !sessionId) {
      throw new Error('app and sessionId are required')
    }
    await openSessionInApp({ app, sessionId, cwd: text(args, 'cwd') })
  })

  ipc.handle('sessionLinks:listBotSessions', async (): Promise<Record<string, string[]>> => {
    const out: Record<string, string[]> = {}
    for (const bot of store.getBots?.() ?? []) {
      out[bot.id] = await listBotSessionIds(botHomeFolder(bot))
    }
    return out
  })

  ipc.handle('sessionLinks:listBotFolders', async (): Promise<Record<string, string[]>> => {
    const out: Record<string, string[]> = {}
    for (const bot of store.getBots?.() ?? []) {
      out[bot.id] = await listBotFolders(botHomeFolder(bot))
    }
    return out
  })

  ipc.handle('sessionLinks:archiveInClaudeDesktop', async (_event, rawArgs?: unknown) => {
    const sessionId = text(record(rawArgs), 'sessionId')
    if (!sessionId || !CLAUDE_SESSION_ID_PATTERN.test(sessionId)) {
      throw new Error('A Claude session id is required')
    }
    return archiveClaudeDesktopSession(sessionId)
  })

  ipc.handle('sessionLinks:listClaudeCloudSessions', async (_event, rawArgs?: unknown) => {
    const args = record(rawArgs)
    const profileId = text(args, 'profileId')
    if (!profileId) {
      throw new Error('profileId is required')
    }
    return listClaudeCloudSessions(profileId, {
      trust: args.trust === true,
      fresh: args.fresh === true
    })
  })

  ipc.handle('sessionLinks:prepareRemoteClaudeSession', async (event, rawArgs?: unknown) => {
    const args = record(rawArgs)
    const profileId = text(args, 'profileId')
    const partition = text(args, 'partition')
    const title = text(args, 'title')
    const cwd = text(args, 'cwd')
    const requestId = text(args, 'requestId')
    if (!profileId || !partition || !title) {
      throw new Error('profileId, partition and title are required')
    }
    // No cwd: no workspace is on this computer yet, so the chat opens in the home folder.
    return prepareClaudeRemoteSession(
      { profileId, partition, title, cwd: cwd || null },
      (progress) => {
        if (requestId && !event.sender.isDestroyed()) {
          event.sender.send(CLAUDE_REMOTE_PROGRESS_CHANNEL, { requestId, ...progress })
        }
      }
    )
  })

  ipc.handle('sessionLinks:remoteClaudeSessionDetails', async (_event, rawArgs?: unknown) => {
    const partition = text(record(rawArgs), 'partition')
    if (!partition) {
      throw new Error('partition is required')
    }
    return listClaudeRemoteSessionDetails(claudeRemoteApi(partition))
  })

  ipc.handle('sessionLinks:setBotSession', async (_event, rawArgs?: unknown) => {
    const args = record(rawArgs)
    const botId = text(args, 'botId')
    const agent = text(args, 'agent')
    const sessionId = text(args, 'sessionId')
    const bot = (store.getBots?.() ?? []).find((entry) => entry.id === botId)
    if (!bot || !agent || !sessionId) {
      throw new Error('bot, agent and sessionId are required')
    }
    await setBotSessionAttached(
      botHomeFolder(bot),
      { agent, sessionId, title: text(args, 'title') ?? '' },
      args.attached === true
    )
  })
}
