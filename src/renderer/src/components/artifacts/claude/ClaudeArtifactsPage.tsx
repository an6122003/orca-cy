import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, PanelsTopLeft } from 'lucide-react'
import { toast } from 'sonner'
import { RailPage } from '@/components/rail-page/RailPage'
import { RailPageHeader, RailPageRefreshButton } from '@/components/rail-page/RailPageHeader'
import {
  openClaudeWebPage,
  type ClaudeArtifactAccount
} from '@/components/native-chat/tools/artifacts/claude-artifact-browser'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { ClaudeArtifactsWebview, type ClaudeArtifactsPageState } from './ClaudeArtifactsWebview'
import {
  CLAUDE_ARTIFACTS_URL,
  readClaudeArtifactsAccountKey,
  saveClaudeArtifactsAccountKey,
  useClaudeArtifactAccounts
} from './claude-artifacts-source'

const STARTING: ClaudeArtifactsPageState = {
  url: CLAUDE_ARTIFACTS_URL,
  canGoBack: false,
  loading: true
}

function useEscapeToClose(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented && !isImeOwnedKeyboardEvent(event)) {
        event.preventDefault()
        appStoreActions.closeArtifactsPage()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}

function HeaderButton({
  label,
  disabled,
  onClick,
  children
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-toolbar"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

function AccountPicker({
  accounts,
  account,
  onChoose
}: {
  accounts: readonly ClaudeArtifactAccount[]
  account: ClaudeArtifactAccount
  onChoose: (key: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Select value={account.key} onValueChange={onChoose}>
      <SelectTrigger
        size="sm"
        className="max-w-56 min-w-0"
        aria-label={t('components.artifacts.claude.account', 'Claude account')}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {accounts.map((entry) => (
          <SelectItem key={entry.key} value={entry.key}>
            {entry.who}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function ClaudeArtifactsPage({
  sourceSwitch
}: {
  sourceSwitch: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const accounts = useClaudeArtifactAccounts()
  const worktreeId = useAppStoreKey('activeWorktreeId')
  const [chosenKey, setChosenKey] = useState(readClaudeArtifactsAccountKey)
  const [page, setPage] = useState(STARTING)
  const webviewRef = useRef<Electron.WebviewTag | null>(null)
  const account = accounts.find((entry) => entry.key === chosenKey) ?? accounts[0]
  const onStateChange = useCallback((next: ClaudeArtifactsPageState) => setPage(next), [])
  useEscapeToClose()

  const openInTab = (): void => {
    if (!worktreeId) {
      return
    }
    void openClaudeWebPage(page.url || CLAUDE_ARTIFACTS_URL, worktreeId, account)
      .catch(() => false)
      .then((opened) => {
        if (opened) {
          appStoreActions.closeArtifactsPage()
          return
        }
        toast.error(
          t('components.native-chat.claudeArtifact.openFailed', 'Could not open the artifact')
        )
      })
  }

  return (
    <RailPage as="main">
      <RailPageHeader
        title={t('auto.components.artifacts.ArtifactsPage.title', 'Artifacts')}
        scope={
          <>
            {sourceSwitch}
            {accounts.length > 1 ? (
              <AccountPicker
                accounts={accounts}
                account={account}
                onChoose={(key) => {
                  saveClaudeArtifactsAccountKey(key)
                  setPage(STARTING)
                  setChosenKey(key)
                }}
              />
            ) : null}
          </>
        }
        actions={
          <>
            <HeaderButton
              label={t('components.artifacts.claude.back', 'Back')}
              disabled={!page.canGoBack}
              onClick={() => webviewRef.current?.goBack()}
            >
              <ArrowLeft className="size-4" />
            </HeaderButton>
            <HeaderButton
              label={t('components.artifacts.claude.openInTab', 'Open in a browser tab')}
              disabled={!worktreeId}
              onClick={openInTab}
            >
              <PanelsTopLeft className="size-4" />
            </HeaderButton>
            <RailPageRefreshButton
              label={t('auto.components.artifacts.ArtifactsPage.refresh', 'Refresh')}
              busy={page.loading}
              onRefresh={() => webviewRef.current?.reload()}
            />
          </>
        }
      />
      <ClaudeArtifactsWebview
        key={account.key}
        account={account}
        webviewRef={webviewRef}
        onStateChange={onStateChange}
      />
    </RailPage>
  )
}
