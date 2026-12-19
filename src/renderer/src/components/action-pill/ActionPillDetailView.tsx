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
import { DISMISS_TARGET, DetailDismissButton } from './ActionPillDismiss'
import { OpenOnly, PromptView, type PromptAnswer } from './ActionPillPromptView'
import { WaitTime, WhoFace, itemTitle, whoParts } from './ActionPillWho'

// Long enough to read "Sent" before the item slides away.
const SENT_HOLD_MS = 650
const FAILED: ActionPillAnswerResult = { ok: false }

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

  /** A prompt that had already closed is done all the same; one that changed is read again. */
  const settle = (target: string, result: ActionPillAnswerResult): void => {
    if (result.ok) {
      setSend({ status: 'sent', target, ...(result.gone ? { gone: true } : {}) })
      return
    }
    setSend({ status: result.changed ? 'changed' : 'failed', target })
    if (!result.changed) {
      shake(promptRef.current)
    }
    setReads((count) => count + 1)
  }

  const answer = async (
    prompt: ActionPillPrompt,
    target: string,
    body: PromptAnswer
  ): Promise<void> => {
    if (isBusy(send)) {
      return
    }
    setSend({ status: 'sending', target })
    const result = await api.answer({ id: item.id, key: prompt.key, ...body }).catch(() => FAILED)
    settle(target, result)
  }

  const dismiss = async (): Promise<void> => {
    if (isBusy(send)) {
      return
    }
    setSend({ status: 'sending', target: DISMISS_TARGET })
    const key = detail?.kind === 'prompt' ? detail.prompt.key : undefined
    const result = await api.dismiss({ id: item.id, ...(key ? { key } : {}) }).catch(() => FAILED)
    settle(DISMISS_TARGET, result)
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
          <OpenOnly text={detail.text} expired={detail.expired === true} />
        )}
      </div>
      {send.status === 'failed' ? (
        <p role="alert" className="orca-action-pill-rise text-xs text-destructive">
          {send.target === DISMISS_TARGET
            ? t(
                'actionPill.dismissFailed',
                'That did not go through. Try again, or open it in Orca.'
              )
            : t('actionPill.answerFailed', 'That did not go through. The prompt may have changed.')}
        </p>
      ) : null}
      {send.status === 'changed' ? (
        <p role="status" className="orca-action-pill-rise text-xs text-muted-foreground">
          {t('actionPill.changed', 'This changed while it was open. Here it is now.')}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <Button
          variant="link-muted"
          size="xs"
          className="-ml-2"
          disabled={isBusy(send)}
          onClick={() => void api.open(item.id)}
        >
          <ExternalLink />
          {t('actionPill.openInOrca', 'Open in Orca')}
        </Button>
        {/* An access request's prompt already has its Decline. */}
        {detail?.kind === 'prompt' && detail.prompt.kind === 'access' ? null : (
          <DetailDismissButton kind={item.dismiss} send={send} onPress={() => void dismiss()} />
        )}
      </div>
    </div>
  )
}
