import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import type { ActionPillApi } from '../../../../preload/api/window-ui/action-pill-api'
import type {
  ActionPillDetail,
  ActionPillItem,
  ActionPillOption,
  ActionPillPrompt
} from '../../../../shared/action-pill/action-pill-types'

type DetailViewProps = {
  api: ActionPillApi
  item: ActionPillItem
  label: string
  onBack: (() => void) | null
}

type AnswerChoice = { optionId: string } | { text: string }

/** One waiting item's content, answered here when its chat allows, otherwise opened in Orca. */
export function ActionPillDetailView({
  api,
  item,
  label,
  onBack
}: DetailViewProps): React.JSX.Element {
  const t = useTranslate()
  const [detail, setDetail] = useState<ActionPillDetail | null>(null)
  const [loadCount, setLoadCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let disposed = false
    void api
      .detail(item.id)
      .then((next) => {
        if (!disposed) {
          setDetail(next ?? { kind: 'open-only' })
        }
      })
      .catch(() => {
        if (!disposed) {
          setDetail({ kind: 'open-only' })
        }
      })
    return () => {
      disposed = true
    }
  }, [api, item.id, loadCount])

  const answer = useCallback(
    async (prompt: ActionPillPrompt, choice: AnswerChoice): Promise<void> => {
      setBusy(true)
      setFailed(false)
      const result = await api
        .answer({ id: item.id, itemId: prompt.itemId, revision: prompt.revision, ...choice })
        .catch(() => ({ ok: false }))
      // On success main closes the panel; on failure the prompt likely moved on, so read it again.
      if (!result.ok) {
        setBusy(false)
        setFailed(true)
        setLoadCount((count) => count + 1)
      }
    },
    [api, item.id]
  )

  return (
    <div className="flex flex-col gap-3 p-3 text-[13px]">
      <div className="flex min-w-0 items-center gap-1">
        {onBack ? (
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={t('actionPill.back', 'Back')}
            onClick={onBack}
          >
            <ArrowLeft />
          </Button>
        ) : null}
        <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>
      </div>
      {detail === null ? (
        <p className="text-muted-foreground">{t('actionPill.loading', 'Loading…')}</p>
      ) : detail.kind === 'prompt' ? (
        <PromptView
          key={`${detail.prompt.itemId}:${detail.prompt.revision}`}
          prompt={detail.prompt}
          busy={busy}
          onAnswer={(choice) => void answer(detail.prompt, choice)}
        />
      ) : (
        <OpenOnlyView text={detail.text} />
      )}
      {failed ? (
        <p role="alert" className="text-destructive">
          {t('actionPill.answerFailed', 'That did not go through. The prompt may have changed.')}
        </p>
      ) : null}
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        disabled={busy}
        onClick={() => void api.open(item.id)}
      >
        <ExternalLink />
        {t('actionPill.openInOrca', 'Open in Orca')}
      </Button>
    </div>
  )
}

function OpenOnlyView({ text }: { text?: string }): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-col gap-2">
      {text ? (
        <pre className="max-h-48 scrollbar-sleek overflow-auto rounded-md bg-(--notice-secondary) p-2 font-sans text-xs whitespace-pre-wrap">
          {text}
        </pre>
      ) : null}
      <p className="text-muted-foreground">
        {t('actionPill.openOnly', 'Answer this one in Orca.')}
      </p>
    </div>
  )
}

function PromptView({
  prompt,
  busy,
  onAnswer
}: {
  prompt: ActionPillPrompt
  busy: boolean
  onAnswer: (choice: AnswerChoice) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [text, setText] = useState('')
  const reply = text.trim()
  return (
    <div className="flex flex-col gap-2">
      {prompt.kind === 'approval' ? (
        <>
          <p>{t('actionPill.approval.title', 'Allow {{tool}}?', { tool: prompt.tool })}</p>
          {prompt.summary ? (
            <pre className="max-h-40 scrollbar-sleek overflow-auto rounded-md bg-(--notice-secondary) p-2 font-sans text-xs whitespace-pre-wrap">
              {prompt.summary}
            </pre>
          ) : null}
        </>
      ) : (
        <>
          {prompt.header ? <p className="text-xs text-muted-foreground">{prompt.header}</p> : null}
          <p className="whitespace-pre-wrap">{prompt.question}</p>
        </>
      )}
      <OptionButtons
        options={prompt.options}
        busy={busy}
        onPick={(optionId) => onAnswer({ optionId })}
      />
      {prompt.kind === 'question' && prompt.acceptsText ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (reply) {
              onAnswer({ text: reply })
            }
          }}
        >
          <Textarea
            value={text}
            rows={2}
            disabled={busy}
            placeholder={t('actionPill.reply.placeholder', 'Type a reply')}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing &&
                reply
              ) {
                event.preventDefault()
                onAnswer({ text: reply })
              }
            }}
          />
          <Button type="submit" size="sm" className="self-end" disabled={busy || !reply}>
            {t('actionPill.reply.send', 'Send')}
          </Button>
        </form>
      ) : null}
    </div>
  )
}

function OptionButtons({
  options,
  busy,
  onPick
}: {
  options: ActionPillOption[]
  busy: boolean
  onPick: (optionId: string) => void
}): React.JSX.Element | null {
  if (options.length === 0) {
    return null
  }
  return (
    <div className="flex flex-col gap-1.5">
      {options.map((option, index) => (
        <Button
          key={option.id}
          variant={index === 0 ? 'default' : 'outline'}
          size="sm"
          className="h-auto min-h-8 justify-start text-left whitespace-normal"
          title={option.description}
          disabled={busy}
          onClick={() => onPick(option.id)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  )
}
