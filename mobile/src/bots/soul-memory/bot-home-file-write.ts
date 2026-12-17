// A file in a bot's home written on its host, as the desktop's Settings writes one: only while disk
// still holds what the phone read, so a change the bot made in between is refused, never overwritten.
import { getWrittenContentDiskSignature } from '../../../../src/shared/file-write/disk-baseline-signature'
import { parseFileWriteResult } from '../../../../src/shared/file-write/file-write-disk-precondition'
import { worktreeFileGuardedWrite } from '../../files/preview/mobile-file-preview-operations'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { botHomeWorktree } from './use-bot-home-files'

export type BotHomeFileWrite = 'saved' | 'changed-on-disk'

/** Writes `next` over `base`, the text last read; throws the host's refusal. */
export async function writeBotHomeFile(
  client: RpcClient,
  folderWorkspaceId: string,
  relativePath: string,
  next: string,
  base: string
): Promise<BotHomeFileWrite> {
  const reply = await worktreeFileGuardedWrite.request(
    client,
    {
      worktree: botHomeWorktree(folderWorkspaceId),
      relativePath,
      content: next,
      diskPrecondition: {
        expectedSignature: getWrittenContentDiskSignature(base),
        // Why: the phone read the file as UTF-8, so bytes that aren't would be rewritten unasked.
        requireLosslessUtf8: true,
        // A file that isn't there yet reads as empty, as on the desktop.
        ...(base === '' ? { allowMissing: true } : {})
      }
    },
    { failWhenDisconnected: true }
  )
  const verdict = worktreeFileGuardedWrite.interpret(reply)
  if (!verdict.accepted) {
    throw new Error(reply.ok ? '' : reply.error.message)
  }
  return parseFileWriteResult(verdict.value).ok ? 'saved' : 'changed-on-disk'
}
