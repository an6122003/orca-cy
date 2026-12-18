import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { ActionPillApi } from '../../../../preload/api/window-ui/action-pill-api'
import type {
  ActionPillAnswerResult,
  ActionPillDetail,
  ActionPillItem,
  ActionPillPrompt
} from '../../../../shared/action-pill/action-pill-types'
import { shake } from './action-pill-feedback'
import { isBusy, type SendState } from './ActionPillChoices'
import { OpenOnly, PromptView, type PromptAnswer } from './ActionPillPromptView'
import { WaitTime, WhoFace, itemTitle, whoParts } from './ActionPillWho'

// Long enough to read "Sent" before the item slides away.
const SENT_HOLD_MS = 650

type DetailViewProps = {
  api: ActionPillApi
  item: ActionPillItem
  onAnswered: (item: ActionPillItem) => void
}

/** One waiting item: who asks, the whole prompt, and its answer sent from here. */
export function ActionPillDetailView({
  api,
  item,
  onAnswered
}: DetailViewProps): React.JSX.Element {
  const t = useTranslate()
  const [detail, setDetail] = useState<ActionPillDetail | null>(null)
  const [reads, setReads] = useState(0)
  const [send, setSend] = useState<SendState>({ status: 'idle' })
  const promptRef = useRef<HTMLDivElement>(null)
  const answered = useEffectEvent(() => onAnswered(item))

  useEffect(() => {
    let disposed = false
    void api.detail(item.id).then(
      (next) => {
        if (!disposed) {
          setDetail(next ?? { kind: 'open-only' })
        }
      },
      () => {
        if (!disposed) {
          setDetail({ kind: 'open-only' })
        }
      }
    )
    return () => {
      disposed = true
    }
  }, [api, item.id, reads])

  useEffect(() => {
    if (send.status !== 'sent') {
      return
    }
    const timer = setTimeout(() => answered(), SENT_HOLD_MS)
    return () => clearTimeout(timer)
  }, [send.status])

  const answer = async (
    prompt: ActionPillPrompt,
    target: string,
    body: PromptAnswer
  ): Promise<void> => {
    if (isBusy(send)) {
      return
    }
    setSend({ status: 'sending', target })
    const failed: ActionPillAnswerResult = { ok: false }
    const result = await api.answer({ id: item.id, key: prompt.key, ...body }).catch(() => failed)
    if (result.ok) {
      setSend({ status: 'sent', target })
      return
    }
    setSend({ status: 'failed' })
    shake(promptRef.current)
    // Most likely it moved on, or was answered elsewhere: read what waits now.
    setReads((count) => count + 1)
  }

  const parts = whoParts(t, item)
  return (
    <div className="flex flex-col gap-3 px-3 pt-3 pb-2 text-[13px]">
      <div className="flex min-w-0 items-start gap-2.5">
        <WhoFace item={item} large />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 font-semibold break-words">{itemTitle(t, item)}</p>
          <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className="min-w-0 truncate">{parts.join(' · ')}</span>
            <WaitTime since={item.since} />
          </p>
        </div>
      </div>
      <div ref={promptRef}>
        {detail === null ? (
          <p className="text-muted-foreground">{t('actionPill.loading', 'Loading…')}</p>
        ) : detail.kind === 'prompt' ? (
          <div key={detail.prompt.key} className="orca-action-pill-rise">
            <PromptView
              prompt={detail.prompt}
              send={send}
              onAnswer={(target, body) => void answer(detail.prompt, target, body)}
            />
          </div>
        ) : (
          <OpenOnly text={detail.text} />
        )}
      </div>
      {send.status === 'failed' ? (
        <p role="alert" className="orca-action-pill-rise text-xs text-destructive">
          {t('actionPill.answerFailed', 'That did not go through. The prompt may have changed.')}
        </p>
      ) : null}
      <Button
        variant="link-muted"
        size="xs"
        className="-ml-2 self-start"
        disabled={isBusy(send)}
        onClick={() => void api.open(item.id)}
      >
        <ExternalLink />
        {t('actionPill.openInOrca', 'Open in Orca')}
      </Button>
    </div>
  )
}
