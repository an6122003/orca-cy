import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ExternalLink, PanelRight, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import {
  nativeChatClaudeArtifacts,
  type NativeChatClaudeArtifact
} from '../../../../../../shared/native-chat/tools/native-chat-claude-artifacts'
import type { NativeChatBlock } from '../../../../../../shared/native-chat/native-chat-types'
import {
  useNativeChatVisualOwner,
  type NativeChatVisualOwner
} from '../../media/visuals/native-chat-visual-owner'
import { openClaudeWebPage, type ClaudeArtifactAccount } from './claude-artifact-browser'
import { useClaudeArtifactAccount } from './use-claude-artifact-account'

function ClaudeArtifactCard({
  artifact,
  owner,
  account
}: {
  artifact: NativeChatClaudeArtifact
  owner: NativeChatVisualOwner
  account: ClaudeArtifactAccount | null
}): React.JSX.Element {
  const t = useTranslate()
  const [opening, setOpening] = useState(false)
  const openInSystem = (): void => {
    openAppHttpLink(artifact.url, { destination: 'system' })
  }
  const open = (): void => {
    if (!account) {
      openInSystem()
      return
    }
    setOpening(true)
    void openClaudeWebPage(artifact.url, owner.worktreeId, account)
      .then((opened) => {
        if (!opened) {
          openInSystem()
        }
      })
      .catch((error: unknown) =>
        toast.error(
          t('components.native-chat.claudeArtifact.openFailed', 'Could not open the artifact'),
          {
            description: error instanceof Error ? error.message : String(error)
          }
        )
      )
      .finally(() => setOpening(false))
  }
  const title =
    artifact.title ??
    artifact.fileName ??
    t('components.native-chat.claudeArtifact.title', 'Artifact')
  const detail = [
    artifact.version === null
      ? null
      : t('components.native-chat.claudeArtifact.version', 'Version {{version}}', {
          version: artifact.version
        }),
    account
      ? t('components.native-chat.claudeArtifact.signedInAs', 'Opens as {{account}}', {
          account: account.who
        })
      : null
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div
      role="group"
      aria-label={title}
      className="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-card px-2.5 py-2 text-sm"
      data-claude-artifact-card=""
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <Sparkles className="size-3.5" />
      </span>
      <button
        type="button"
        className="min-w-0 flex-1 text-left"
        onClick={open}
        title={artifact.url}
      >
        <span className="block truncate font-medium text-foreground">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {detail || t('components.native-chat.claudeArtifact.published', 'Published to claude.ai')}
        </span>
      </button>
      <Button size="xs" variant="secondary" onClick={open} disabled={opening}>
        <PanelRight className="size-3.5" />
        {t('components.native-chat.claudeArtifact.open', 'Open')}
      </Button>
      <Button
        size="icon-xs"
        variant="ghost"
        onClick={openInSystem}
        aria-label={t(
          'components.native-chat.claudeArtifact.openInBrowser',
          'Open in your browser'
        )}
        title={t('components.native-chat.claudeArtifact.openInBrowser', 'Open in your browser')}
      >
        <ExternalLink className="size-3.5" />
      </Button>
    </div>
  )
}

/** Pages Claude's Artifact tool published in this run, each opening beside the chat in the browser
 *  profile kept for the chat's Claude account. */
export function NativeChatClaudeArtifactCards({
  blocks
}: {
  blocks: readonly NativeChatBlock[]
}): React.JSX.Element | null {
  const owner = useNativeChatVisualOwner()
  const account = useClaudeArtifactAccount(owner)
  const artifacts = useMemo(() => nativeChatClaudeArtifacts(blocks), [blocks])
  if (!owner || artifacts.length === 0) {
    return null
  }
  return (
    <div className="mt-1 flex flex-col gap-1">
      {artifacts.map((artifact) => (
        <ClaudeArtifactCard
          key={artifact.url}
          artifact={artifact}
          owner={owner}
          account={account}
        />
      ))}
    </div>
  )
}
