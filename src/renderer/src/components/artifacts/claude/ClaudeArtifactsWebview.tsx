import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import { ORCA_BROWSER_GUEST_WEB_PREFERENCES_ATTRIBUTE } from '../../../../../shared/browser/guest-lifecycle/browser-guest-web-preferences'
import { moveFocusToRendererBeforeWebviewDetach } from '@/components/browser-pane/host-guest/webview-registry'
import {
  claudeArtifactBrowserProfile,
  type ClaudeArtifactAccount
} from '@/components/native-chat/tools/artifacts/claude-artifact-browser'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { CLAUDE_ARTIFACTS_URL } from './claude-artifacts-source'

const ABORTED = -3

export type ClaudeArtifactsPageState = { url: string; canGoBack: boolean; loading: boolean }

async function accountPartition(account: ClaudeArtifactAccount): Promise<string | null> {
  const profile = await claudeArtifactBrowserProfile(account)
  // Resolving also loads the browser in main, which must be up before a webview may attach.
  return profile ? window.api.browser.sessionResolvePartition({ profileId: profile.id }) : null
}

/** claude.ai's own artifacts page, signed in as `account`. Mount it keyed by account. */
export function ClaudeArtifactsWebview({
  account,
  webviewRef,
  onStateChange
}: {
  account: ClaudeArtifactAccount
  webviewRef: React.RefObject<Electron.WebviewTag | null>
  onStateChange: (state: ClaudeArtifactsPageState) => void
}): React.JSX.Element {
  const t = useTranslate()
  const containerRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'starting' | 'shown' | 'failed'>('starting')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let disposed = false
    let detach: (() => void) | undefined
    const fail = (): void => {
      if (!disposed) {
        setStatus('failed')
        onStateChange({ url: CLAUDE_ARTIFACTS_URL, canGoBack: false, loading: false })
      }
    }
    const attach = (container: HTMLDivElement, partition: string): (() => void) => {
      const webview = document.createElement('webview')
      webview.setAttribute('partition', partition)
      webview.setAttribute('webpreferences', ORCA_BROWSER_GUEST_WEB_PREFERENCES_ATTRIBUTE)
      webview.className = 'absolute inset-0 flex size-full border-none'
      let ready = false
      let loading = true
      // Electron throws on getURL and canGoBack until the first dom-ready.
      const report = (): void => {
        if (!disposed) {
          onStateChange({
            url: ready ? webview.getURL() : CLAUDE_ARTIFACTS_URL,
            canGoBack: ready && webview.canGoBack(),
            loading
          })
        }
      }
      webview.addEventListener('did-start-loading', () => {
        loading = true
        report()
      })
      webview.addEventListener('did-stop-loading', () => {
        loading = false
        report()
      })
      webview.addEventListener('did-navigate', report)
      webview.addEventListener('did-navigate-in-page', report)
      webview.addEventListener('dom-ready', () => {
        ready = true
        if (!disposed) {
          setStatus('shown')
        }
      })
      webview.addEventListener('did-fail-load', (event) => {
        if (event.isMainFrame && event.errorCode !== ABORTED) {
          fail()
        }
      })
      container.appendChild(webview)
      webview.setAttribute('src', CLAUDE_ARTIFACTS_URL)
      webviewRef.current = webview
      return () => {
        webviewRef.current = null
        moveFocusToRendererBeforeWebviewDetach(webview)
        webview.remove()
      }
    }
    void accountPartition(account).then((partition) => {
      if (disposed) {
        return
      }
      if (!partition || !containerRef.current) {
        fail()
        return
      }
      detach = attach(containerRef.current, partition)
    }, fail)
    return () => {
      disposed = true
      detach?.()
    }
  }, [account, attempt, onStateChange, webviewRef])

  return (
    <div className="relative flex min-h-0 flex-1 bg-background" ref={containerRef}>
      {status === 'starting' ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-background">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : null}
      {status === 'failed' ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background px-6 text-center">
          <AlertCircle className="size-6 text-muted-foreground" />
          <p className="text-sm font-medium">
            {t('components.artifacts.claude.failed', 'Could not open claude.ai')}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setStatus('starting')
              setAttempt((count) => count + 1)
            }}
          >
            {t('auto.components.artifacts.ArtifactsPage.retry', 'Retry')}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
