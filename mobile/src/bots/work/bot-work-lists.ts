// What Settings › Projects and Settings › Sessions list, as the desktop's BotProjectsPage and
// BotSessionsPage do: from the bot's memory/sessions.md, the host's projects and its AI-session scan.
import * as z from 'zod'
import {
  aiVaultAgentLabel,
  isAiVaultAgent
} from '../../../../src/shared/ai-vault/contracts/ai-vault-types'
import {
  inBotFolders,
  tildePath,
  type BotAttachedSession,
  type BotSessionsFile
} from '../../../../src/shared/bots/bot-sessions-file'
import { salvagingArray } from '../../../../src/shared/validation/zod-salvage'

/** The scan's rows as these lists read them; a row that can't be read drops alone. */
const sessionRows = salvagingArray(
  z.object({
    id: z.string(),
    sessionId: z.string(),
    agent: z.string(),
    title: z.string(),
    cwd: z.string().nullable().catch(null),
    updatedAt: z.string().nullable().catch(null)
  })
)

export type BotWorkSession = z.output<typeof sessionRows>[number]

export function readBotWorkSessions(rows: readonly unknown[]): BotWorkSession[] {
  const read = sessionRows.safeParse(rows)
  return read.success ? read.data : []
}

/** A project as the host's repo.list sends it; folders opened in Orca aren't projects here. */
export type BotHostProject = { id: string; displayName: string; path?: string; kind?: unknown }

export type BotAddableProject = { id: string; name: string; path: string }

/** Orca's projects not yet in the bot's folders, as the desktop's Add a project lists them. */
export function addableBotProjects(
  projects: readonly BotHostProject[],
  folders: readonly string[],
  home: string | null
): BotAddableProject[] {
  return projects.flatMap((project) =>
    project.kind !== 'folder' && project.path && !inBotFolders(project.path, folders, home)
      ? [{ id: project.id, name: project.displayName, path: project.path }]
      : []
  )
}

/** Sessions in the bot's folders it wasn't given, in the scan's order. */
export function botProjectSessions(
  sessions: readonly BotWorkSession[],
  file: BotSessionsFile,
  home: string | null
): BotWorkSession[] {
  const given = new Set(file.attached.map((entry) => entry.id))
  return sessions.filter(
    (session) =>
      !given.has(session.sessionId.toLowerCase()) && inBotFolders(session.cwd, file.folders, home)
  )
}

/** "Claude · ~/Projects/kanban-app · 12/15/2026": its agent, folder and last change. */
export function botSessionDetail(
  session: BotWorkSession | undefined,
  home: string | null,
  formatDate: (iso: string) => string
): string {
  if (!session) {
    return ''
  }
  const agent = isAiVaultAgent(session.agent) ? aiVaultAgentLabel(session.agent) : session.agent
  const when = session.updatedAt ? formatDate(session.updatedAt) : ''
  return [agent, session.cwd ? tildePath(session.cwd, home) : '', when].filter(Boolean).join(' · ')
}

/** A given session's row: the scan's title and detail, else what sessions.md says of it. */
export function givenSessionRow(
  entry: BotAttachedSession,
  scanned: ReadonlyMap<string, BotWorkSession>,
  home: string | null,
  formatDate: (iso: string) => string
): { title: string; detail: string } {
  const session = scanned.get(entry.id)
  return {
    title: session?.title || entry.title || entry.id,
    detail: botSessionDetail(session, home, formatDate) || entry.agent
  }
}

/** The scan by session id, lower-cased as sessions.md's ids are. */
export function botSessionsById(
  sessions: readonly BotWorkSession[]
): ReadonlyMap<string, BotWorkSession> {
  return new Map(sessions.map((session) => [session.sessionId.toLowerCase(), session]))
}
