import type { PublicKnownRuntimeEnvironment } from '../host-catalog/runtime-environments'
import type { RuntimeStatus } from '../session-graph/runtime-session-contracts'

export type TailscaleMachineOs = 'linux' | 'windows' | 'macOS'

/** An online tailnet peer that could host Orca; never carries node keys or pairing links. */
export type TailscaleMachine = {
  id: string
  hostName: string
  /** MagicDNS name without its trailing dot; null when the peer has none. */
  dnsName: string | null
  os: TailscaleMachineOs
  ipv4: string
  orcaRunning: boolean
  /** The user ~/.ssh/config names for this machine; null means the person types one. */
  sshUser: string | null
}

export type TailscaleMachineList =
  | { state: 'not-installed' }
  | { state: 'not-running' }
  | { state: 'ready'; machines: TailscaleMachine[]; defaultSshUser: string | null }

export type TailscaleMachinePairFailure =
  | 'machine-offline'
  | 'needs-ssh-user'
  | 'ssh-missing'
  | 'ssh-login'
  | 'ssh-host-key'
  | 'ssh-unreachable'
  | 'no-pairing-link'
  | 'add-failed'

export type TailscaleMachinePairRequest = {
  machineId: string
  sshUser?: string
}

export type TailscaleMachinePairResult =
  | {
      ok: true
      environment: PublicKnownRuntimeEnvironment
      runtimeStatus: RuntimeStatus
      updatedExisting?: true
    }
  | {
      ok: false
      failure: TailscaleMachinePairFailure
      /** Only for add-failed: the saving step's own text, with the pairing link removed. */
      message?: string
    }
