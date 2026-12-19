// Items the person hid from the pill on this computer, kept across restarts in one small file. Each
// is named by the item and its revision, so a hidden item stays hidden while a new wait in the same
// chat or pane shows.
import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const DISMISSALS_FILE = 'action-pill-dismissals.json'
// A hide outlives any wait worth remembering; past this the item would long have changed anyway.
export const DISMISSAL_TTL_MS = 30 * 24 * 60 * 60_000
export const MAX_DISMISSALS = 500
const MAX_FIELD_LENGTH = 4096

export type ActionPillDismissal = { key: string; revision: string; at: number }

function isField(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_FIELD_LENGTH
}

/** One hide per item, the newest; none past the TTL; oldest first and at most the cap. */
function normalized(list: readonly ActionPillDismissal[], now: number): ActionPillDismissal[] {
  const newest = new Map<string, ActionPillDismissal>()
  for (const entry of list) {
    const kept = newest.get(entry.key)
    if (now - entry.at <= DISMISSAL_TTL_MS && (!kept || entry.at >= kept.at)) {
      newest.set(entry.key, entry)
    }
  }
  const sorted = [...newest.values()].sort((a, b) => a.at - b.at)
  return sorted.slice(Math.max(0, sorted.length - MAX_DISMISSALS))
}

/** The saved hides still worth keeping; a malformed entry is skipped, not the file. */
export function readDismissals(raw: unknown, now: number): ActionPillDismissal[] {
  const list = raw && typeof raw === 'object' && 'hidden' in raw ? raw.hidden : null
  if (!Array.isArray(list)) {
    return []
  }
  const valid: ActionPillDismissal[] = []
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') {
      continue
    }
    const key = 'key' in entry ? entry.key : undefined
    const revision = 'revision' in entry ? entry.revision : undefined
    const at = 'at' in entry ? entry.at : undefined
    if (isField(key) && isField(revision) && typeof at === 'number' && Number.isFinite(at)) {
      valid.push({ key, revision, at })
    }
  }
  return normalized(valid, now)
}

/** Adds a hide, replacing the item's older one. */
export function withDismissal(
  list: readonly ActionPillDismissal[],
  entry: ActionPillDismissal,
  now: number
): ActionPillDismissal[] {
  return normalized([...list, entry], now)
}

export function isDismissed(
  list: readonly ActionPillDismissal[],
  key: string,
  revision: string
): boolean {
  return list.some((entry) => entry.key === key && entry.revision === revision)
}

export type ActionPillDismissalFile = {
  read(): Promise<unknown>
  write(content: string): Promise<void>
}

export function actionPillDismissalFile(userDataPath: string): ActionPillDismissalFile {
  const path = join(userDataPath, DISMISSALS_FILE)
  return {
    read: async () => JSON.parse(await readFile(path, 'utf8')),
    write: async (content) => {
      const temporary = `${path}.${process.pid}.tmp`
      await writeFile(temporary, content, { mode: 0o600 })
      await rename(temporary, path)
    }
  }
}

/** The hides in memory for the count's every read, written through to the file one write at a time. */
export class ActionPillDismissals {
  private list: ActionPillDismissal[] = []
  private writing: Promise<void> = Promise.resolve()

  constructor(
    private readonly file: ActionPillDismissalFile,
    private readonly now: () => number = Date.now
  ) {}

  async load(): Promise<void> {
    // Missing or unreadable: nothing is hidden yet.
    const raw = await this.file.read().catch(() => null)
    // A hide made before the read finished is newer than anything saved.
    this.list = readDismissals(
      { hidden: [...readDismissals(raw, this.now()), ...this.list] },
      this.now()
    )
  }

  hidden(key: string, revision: string): boolean {
    return isDismissed(this.list, key, revision)
  }

  hide(key: string, revision: string): Promise<void> {
    const now = this.now()
    this.list = withDismissal(this.list, { key, revision, at: now }, now)
    const content = JSON.stringify({ hidden: this.list })
    this.writing = this.writing
      .then(() => this.file.write(content))
      .catch((error: unknown) => console.warn('[action-pill] could not save a hidden item', error))
    return this.writing
  }
}
