// Calls a runtime method in process as the desktop window does, so the pill's answers run the same
// handler (checks, notices, owed mail) as an answer given in Orca's own bot views.
import { randomUUID } from 'node:crypto'
import { RpcDispatcher } from '../runtime/rpc/dispatcher'
import { DEFAULT_RPC_DISPATCH_CONFIG } from '../runtime/rpc/methods/eager-rpc-method-registry'
import { DESKTOP_RPC_CALLER } from '../runtime/rpc/callers/rpc-caller-identity'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'

export type ActionPillRpcResult = { ok: true; result: unknown } | { ok: false; code: string }

export type ActionPillRpc = (method: string, params: unknown) => Promise<ActionPillRpcResult>

export function actionPillRpc(runtime: OrcaRuntimeService): ActionPillRpc {
  let dispatcher: RpcDispatcher | null = null
  return async (method, params) => {
    dispatcher ??= new RpcDispatcher({ runtime, ...DEFAULT_RPC_DISPATCH_CONFIG })
    const response = await dispatcher.dispatch(
      { id: randomUUID(), authToken: 'action-pill', method, params },
      { caller: DESKTOP_RPC_CALLER }
    )
    return response.ok
      ? { ok: true, result: response.result }
      : { ok: false, code: response.error.code }
  }
}
