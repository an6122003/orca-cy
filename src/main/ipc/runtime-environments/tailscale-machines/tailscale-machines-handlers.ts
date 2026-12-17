import { ipcMain } from 'electron'
import { z } from 'zod'
import type { IpcHandleRegistrar } from '../../lazy-ipc-handle-group'
import { lazyZodSchema } from '../../../../shared/schema/lazy-zod-schema'
import type {
  TailscaleMachine,
  TailscaleMachineList,
  TailscaleMachinePairRequest,
  TailscaleMachinePairResult
} from '../../../../shared/remote-runtime/tailscale-machines/tailscale-machine-contract'
import { verifyAndAddRuntimeEnvironmentFromPairingCode } from '../pairing/runtime-environment-pairing-verification'
import { publishVerifiedPairing } from '../pairing/runtime-environment-verified-pairing-publish'
import { readTailscaleStatus } from './tailscale-cli-status'
import { probeOrcaPort } from './orca-port-probe'
import { isValidSshUser } from '../../../../shared/remote-runtime/tailscale-machines/tailscale-ssh-user-name'
import { redactPairingLink } from './tailscale-pair-command'
import { fetchPairingLinkOverSsh, localAccountName, resolveSshLogin } from './tailscale-ssh-pair'

type TailscaleMachinesHandlerOptions = {
  getUserDataPath: () => string
  invalidateTransport: (environmentId: string) => Promise<void>
}

const PairRequestSchema = lazyZodSchema(() =>
  z.object({
    machineId: z.string().min(1).max(128),
    sshUser: z.string().refine(isValidSshUser).optional()
  })
)

export async function listTailscaleMachines(): Promise<TailscaleMachineList> {
  const status = await readTailscaleStatus()
  if (!status.installed) {
    return { state: 'not-installed' }
  }
  if (!status.running) {
    return { state: 'not-running' }
  }
  const machines = await Promise.all(
    status.peers.map(async (peer): Promise<TailscaleMachine> => {
      const orcaRunning = await probeOrcaPort(peer.ipv4)
      // Only a machine that can be paired needs its SSH user.
      const sshUser = orcaRunning ? (await resolveSshLogin(peer)).user : null
      return { ...peer, orcaRunning, sshUser }
    })
  )
  const local = localAccountName()
  return { state: 'ready', machines, defaultSshUser: local && isValidSshUser(local) ? local : null }
}

export async function pairTailscaleMachine(
  options: TailscaleMachinesHandlerOptions,
  request: TailscaleMachinePairRequest
): Promise<TailscaleMachinePairResult> {
  // Re-read the tailnet so the renderer names a machine but never the address ssh dials.
  const status = await readTailscaleStatus()
  const peer =
    status.installed && status.running
      ? status.peers.find((candidate) => candidate.id === request.machineId)
      : undefined
  if (!peer) {
    return { ok: false, failure: 'machine-offline' }
  }
  const login = await resolveSshLogin(peer)
  const user = login.user ?? request.sshUser
  if (!user) {
    return { ok: false, failure: 'needs-ssh-user' }
  }
  const remote = await fetchPairingLinkOverSsh({ login, user, os: peer.os, address: peer.ipv4 })
  if (!remote.ok) {
    return remote
  }
  const userDataPath = options.getUserDataPath()
  let result: Awaited<ReturnType<typeof verifyAndAddRuntimeEnvironmentFromPairingCode>>
  try {
    // Settings → Add server's own save: verify, exchange the link for a token, then store.
    result = await verifyAndAddRuntimeEnvironmentFromPairingCode(userDataPath, {
      name: peer.hostName,
      pairingCode: remote.link
    })
  } catch {
    return { ok: false, failure: 'add-failed' }
  }
  if (!result.ok) {
    return {
      ok: false,
      failure: 'add-failed',
      message: redactPairingLink(result.message, remote.link)
    }
  }
  await publishVerifiedPairing(
    userDataPath,
    result,
    result.updatedExisting ? { invalidateTransport: options.invalidateTransport } : null
  )
  return {
    ok: true,
    environment: result.environment,
    runtimeStatus: result.runtimeStatus,
    ...(result.updatedExisting ? { updatedExisting: true as const } : {})
  }
}

export function registerTailscaleMachinesHandlers(
  options: TailscaleMachinesHandlerOptions,
  ipc: IpcHandleRegistrar = ipcMain
): void {
  ipc.handle('runtimeEnvironments:listTailscaleMachines', () => listTailscaleMachines())
  ipc.handle(
    'runtimeEnvironments:pairTailscaleMachine',
    async (_event, input: unknown): Promise<TailscaleMachinePairResult> => {
      const request = PairRequestSchema.safeParse(input)
      return request.success
        ? await pairTailscaleMachine(options, request.data)
        : { ok: false, failure: 'needs-ssh-user' }
    }
  )
}
