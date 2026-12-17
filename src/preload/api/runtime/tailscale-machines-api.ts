/** This computer's tailnet peers that run Orca; desktop-only, so web clients leave it undefined. */
import { ipcRenderer } from 'electron'
import type {
  TailscaleMachineList,
  TailscaleMachinePairRequest,
  TailscaleMachinePairResult
} from '../../../shared/remote-runtime/tailscale-machines/tailscale-machine-contract'

export type TailscaleMachinesPreloadApi = {
  list: () => Promise<TailscaleMachineList>
  /** Asks the machine for an access link over SSH and saves the server; the link stays in main. */
  pair: (args: TailscaleMachinePairRequest) => Promise<TailscaleMachinePairResult>
}

export const tailscaleMachinesApi: TailscaleMachinesPreloadApi = {
  list: () => ipcRenderer.invoke('runtimeEnvironments:listTailscaleMachines'),
  pair: (args) => ipcRenderer.invoke('runtimeEnvironments:pairTailscaleMachine', args)
}
