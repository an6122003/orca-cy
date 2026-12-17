import { win32 } from 'node:path'
import { runProcess } from '@orca/process-host'
import { parseTailscaleStatus, type TailscaleStatusRead } from './tailscale-status-parse'

const STATUS_TIMEOUT_MS = 5_000

export type TailscaleStatusResult =
  | { installed: false }
  | ({ installed: true } & TailscaleStatusRead)

/** Where each platform's Tailscale install puts its CLI, then PATH. */
export function tailscaleCliCandidates(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env
): string[] {
  if (platform === 'darwin') {
    return ['/Applications/Tailscale.app/Contents/MacOS/Tailscale', 'tailscale']
  }
  if (platform === 'win32') {
    const programFiles = env.ProgramFiles || 'C:\\Program Files'
    return [win32.join(programFiles, 'Tailscale', 'tailscale.exe'), 'tailscale.exe']
  }
  return ['tailscale']
}

export async function readTailscaleStatus(): Promise<TailscaleStatusResult> {
  for (const program of tailscaleCliCandidates()) {
    let result: Awaited<ReturnType<typeof runProcess>>
    try {
      result = await runProcess({
        program,
        args: ['status', '--json'],
        timeoutMs: STATUS_TIMEOUT_MS,
        maxOutputBytes: 8 * 1024 * 1024
      })
    } catch {
      // Spawn failed: no CLI at this path.
      continue
    }
    // The CLI answers nonzero when its daemon or app isn't running.
    if (result.code !== 0 || result.timedOut) {
      return { installed: true, running: false }
    }
    return { installed: true, ...parseTailscaleStatus(result.stdout) }
  }
  return { installed: false }
}
