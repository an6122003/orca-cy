import { stat } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { shell } from 'electron'
import { runProcess } from '@orca/process-host'

/** Apps other than Claude Desktop that a session can be opened in; Claude goes through its profiles. */
export type SessionApp = 'codex' | 'antigravity'

const CODEX_THREAD_ID = /^[0-9A-Za-z][0-9A-Za-z-]{7,79}$/
const ANTIGRAVITY_BUNDLE_ID = 'com.google.antigravity'

/** The Codex app (ChatGPT) link that opens one thread, as AllSeeing uses it. */
export function codexThreadUrl(sessionId: string): string | null {
  return CODEX_THREAD_ID.test(sessionId) ? `codex://threads/${sessionId}` : null
}

async function isFolder(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory()
  } catch {
    return false
  }
}

/** Opens a session where it was made: Codex shows the thread itself; Antigravity has no link to
 *  one conversation, so it opens the session's folder, whose agent panel lists it. */
export async function openSessionInApp(args: {
  app: SessionApp
  sessionId: string
  cwd: string | null
}): Promise<void> {
  if (args.app === 'codex') {
    const url = codexThreadUrl(args.sessionId)
    if (!url) {
      throw new Error('This Codex session has no thread id the Codex app can open.')
    }
    await shell.openExternal(url)
    return
  }
  const folder = args.cwd
  if (!folder || !isAbsolute(folder) || !(await isFolder(folder))) {
    throw new Error("This session's folder is gone, so Antigravity can't open it.")
  }
  const result = await runProcess({
    program: '/usr/bin/open',
    args: ['-b', ANTIGRAVITY_BUNDLE_ID, folder],
    timeoutMs: 30_000,
    maxOutputBytes: 64 * 1024
  })
  if (result.code !== 0) {
    throw new Error(
      result.stderr.includes('Unable to find application')
        ? 'Antigravity is not installed.'
        : `Antigravity did not open (${result.stderr.trim() || `exit ${result.code}`}).`
    )
  }
}
