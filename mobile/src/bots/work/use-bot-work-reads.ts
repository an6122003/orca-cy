// What Settings' Projects and Sessions read on the bot's host: its memory/sessions.md (and the
// changes made here), the host's projects, and its recent AI sessions.
import { useEffect, useMemo, useState } from 'react'
import {
  NEW_BOT_SESSIONS_FILE,
  parseBotSessionsFile,
  type BotSessionsFile
} from '../../../../src/shared/bots/bot-sessions-file'
import { agentHistorySessionScan } from '../../agent-history/mobile-agent-history-operations'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { isHostNotConnectedError } from '../../query/host-query-errors'
import { hostReadClient } from '../../query/host-read-client'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { botSkillHostRepos } from '../skills/bot-skills-operations'
import { writeBotHomeFile } from '../soul-memory/bot-home-file-write'
import { useBotHomeFile, type BotHomeFileRead } from '../soul-memory/use-bot-home-files'
import { readBotWorkSessions, type BotHostProject, type BotWorkSession } from './bot-work-lists'

// The file the bot's agent-sessions skill reads; a file name, never translated.
export const BOT_SESSIONS_FILE = 'memory/sessions.md'
// As deep as the desktop's sidebar scans, so the host answers both from one cached scan.
const SESSION_SCAN_LIMIT = 500

export type BotSessionsFileState = {
  read: BotHomeFileRead
  /** Null until read. */
  parsed: BotSessionsFile | null
  /** A change is being written: another waits for it. */
  busy: boolean
  refresh: () => void
  /** Rewrites the file from what was last read; a file not there yet starts from the desktop's. */
  change: (edit: (text: string) => string) => void
}

export function useBotSessionsFile(settings: {
  client: RpcClient | null
  folderWorkspaceId: string
  reads: number
  hostName: string
  showToast: (message: string, durationMs?: number) => void
}): BotSessionsFileState {
  const t = useMobileTranslation()
  const { client, folderWorkspaceId, hostName, showToast } = settings
  const file = useBotHomeFile(client, folderWorkspaceId, BOT_SESSIONS_FILE, settings.reads)
  const [busy, setBusy] = useState(false)
  const text = file.read.status === 'ready' ? file.read.text : null
  const parsed = useMemo(() => (text === null ? null : parseBotSessionsFile(text)), [text])
  const change = (edit: (text: string) => string) => {
    if (!client || text === null || busy) {
      return
    }
    const next = edit(text || NEW_BOT_SESSIONS_FILE)
    setBusy(true)
    void writeBotHomeFile(client, folderWorkspaceId, BOT_SESSIONS_FILE, next, text)
      .then(
        (result) => {
          if (result === 'saved') {
            file.wrote(next)
            return
          }
          file.refresh()
          showToast(
            t('bots.settingsView.changedOnHost', '{{file}} just changed on {{host}}. Try again.', {
              file: BOT_SESSIONS_FILE,
              host: hostName
            }),
            2400
          )
        },
        (error: unknown) =>
          showToast(
            isHostNotConnectedError(error)
              ? t('bots.items.write.offline', '{{host}} is offline.', { host: hostName })
              : error instanceof Error && error.message
                ? error.message
                : t('bots.errors.generic', 'Something went wrong. Try again.'),
            1800
          )
      )
      .finally(() => setBusy(false))
  }
  return { read: file.read, parsed, busy, refresh: file.refresh, change }
}

/** The host's projects, read once per page; null until read, empty when they can't be. */
export function useBotHostProjects(client: RpcClient | null): readonly BotHostProject[] | null {
  const [projects, setProjects] = useState<readonly BotHostProject[] | null>(null)
  useEffect(() => {
    if (!client) {
      return
    }
    let live = true
    botSkillHostRepos
      .request(hostReadClient(client), {})
      .then((reply) => botSkillHostRepos.interpret(reply))
      .then(
        (read) => live && setProjects(read),
        () => live && setProjects([])
      )
    return () => {
      live = false
    }
  }, [client])
  return projects
}

export type BotWorkSessionsRead =
  | { status: 'loading' }
  /** The host can't list its sessions to a phone. */
  | { status: 'unsupported' }
  | { status: 'failed' }
  | { status: 'ready'; sessions: readonly BotWorkSession[] }

/** The host's recent AI sessions, newest first, read again with the route; a failed re-read keeps the list. */
export function useBotWorkSessions(
  client: RpcClient | null,
  supported: boolean,
  routeReads: number
): BotWorkSessionsRead {
  const [read, setRead] = useState<BotWorkSessionsRead>({ status: 'loading' })
  useEffect(() => {
    if (!client || !supported) {
      return
    }
    let live = true
    agentHistorySessionScan
      .request(hostReadClient(client), { limit: SESSION_SCAN_LIMIT })
      .then((reply) => agentHistorySessionScan.interpret(reply))
      .then(
        (result) =>
          live && setRead({ status: 'ready', sessions: readBotWorkSessions(result.sessions) }),
        () =>
          live &&
          setRead((current) => (current.status === 'ready' ? current : { status: 'failed' }))
      )
    return () => {
      live = false
    }
  }, [client, supported, routeReads])
  return supported ? read : { status: 'unsupported' }
}
