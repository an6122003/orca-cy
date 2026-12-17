import { connect } from 'node:net'
import { DEFAULT_WS_PORT } from '../../../runtime/rpc/server/runtime-rpc-pairing-types'

const PROBE_TIMEOUT_MS = 1_500

/** Whether anything accepts TCP on Orca's default serve port; it sends nothing. */
export function probeOrcaPort(address: string, port: number = DEFAULT_WS_PORT): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host: address, port })
    const finish = (open: boolean): void => {
      socket.destroy()
      resolve(open)
    }
    socket.setTimeout(PROBE_TIMEOUT_MS, () => finish(false))
    socket.once('connect', () => finish(true))
    socket.once('error', () => finish(false))
  })
}
