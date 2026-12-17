// Names people gave their Claude Desktop profiles. Launchers such as claude-multi-desktop's
// (`~/Applications/Claude Work.app`) open Claude.app with `--user-data-dir=<profile folder>`;
// the launcher's display name is the name the person knows that profile by. Only each launcher's
// Info.plist name and its executable's text are read.

import { readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'

const MAX_LAUNCHER_BYTES = 64 * 1024
const USER_DATA_DIR = /--user-data-dir=(?:"([^"\n]+)"|'([^'\n]+)'|([^\s"']+))/g

function plistString(plist: string, key: string): string | null {
  const match = new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`).exec(plist)
  return match?.[1]?.trim() || null
}

async function readSmall(path: string): Promise<string | null> {
  try {
    if ((await stat(path)).size > MAX_LAUNCHER_BYTES) {
      return null
    }
    return await readFile(path, 'utf8')
  } catch {
    return null
  }
}

/** The profile folder a launcher opens, by its last path part (`Claude-Second`). */
export function launcherProfileFolder(script: string, home: string): string | null {
  for (const match of script.matchAll(USER_DATA_DIR)) {
    const raw = match[1] ?? match[2] ?? match[3]
    const path = raw?.replace(/^\$HOME|^\$\{HOME\}|^~/, home).replace(/\/+$/, '')
    if (path && path.startsWith('/') && !path.includes('$')) {
      return basename(path) || null
    }
  }
  return null
}

// The sidebar asks every few seconds; launchers change rarely.
const CACHE_MS = 60_000
let cached: { at: number; names: Promise<Map<string, string>> } | null = null

/** Profile folder name → the launcher's name, from launchers in ~/Applications and /Applications.
 *  macOS only; elsewhere the folder names stand. */
export function readClaudeLauncherNames(): Promise<Map<string, string>> {
  const now = Date.now()
  if (!cached || now - cached.at > CACHE_MS) {
    cached = { at: now, names: scanClaudeLauncherNames() }
  }
  return cached.names
}

export async function scanClaudeLauncherNames(
  home = homedir(),
  platform: NodeJS.Platform = process.platform
): Promise<Map<string, string>> {
  const names = new Map<string, string>()
  if (platform !== 'darwin') {
    return names
  }
  for (const dir of [join(home, 'Applications'), '/Applications']) {
    let apps: string[] = []
    try {
      apps = (await readdir(dir)).filter((name) => name.endsWith('.app'))
    } catch {
      continue
    }
    for (const app of apps) {
      const plist = await readSmall(join(dir, app, 'Contents', 'Info.plist'))
      const executable = plist ? plistString(plist, 'CFBundleExecutable') : null
      if (!plist || !executable || executable.includes('/')) {
        continue
      }
      const script = await readSmall(join(dir, app, 'Contents', 'MacOS', executable))
      const folder = script ? launcherProfileFolder(script, home) : null
      const name =
        plistString(plist, 'CFBundleDisplayName') ??
        plistString(plist, 'CFBundleName') ??
        app.slice(0, -'.app'.length)
      if (folder && !names.has(folder)) {
        names.set(folder, name)
      }
    }
  }
  return names
}
