import { isMobileMethodUnavailableError } from '../transport/rpc/mobile-method-unavailable'
import { RpcRefusedError } from '../transport/rpc/rpc-refused-error'
import type { UnvalidatedRpcRequestPort } from '../transport/rpc/unvalidated-rpc-request-port'
import {
  sessionsViewPrepareResumeWrite,
  type MobileSessionsViewResume,
  type MobileSessionsViewRow
} from './sessions-view-operations'

// The computer adds the session's folder as a project and loads its workspace before it answers.
const PREPARE_OPTIONS = { failWhenDisconnected: true, timeoutMs: 3 * 60_000 }

/** The conversation a row's new chat takes over: its own, or the one the computer readies by
 *  adding the session's folder to Orca. `opensOnComputer` is the error for a row it can't ready. */
export async function sessionsViewRowResume(
  client: UnvalidatedRpcRequestPort,
  row: MobileSessionsViewRow,
  opensOnComputer: () => Error
): Promise<MobileSessionsViewResume> {
  if (row.resume) {
    return row.resume
  }
  if (!row.prepareResume) {
    throw opensOnComputer()
  }
  try {
    const { resume } = sessionsViewPrepareResumeWrite.interpret(
      await sessionsViewPrepareResumeWrite.request(client, { rowId: row.id }, PREPARE_OPTIONS)
    )
    return resume
  } catch (failure) {
    // A computer without the request keeps today's answer.
    if (
      failure instanceof RpcRefusedError &&
      isMobileMethodUnavailableError(failure.code, failure.message)
    ) {
      throw opensOnComputer()
    }
    throw failure
  }
}
