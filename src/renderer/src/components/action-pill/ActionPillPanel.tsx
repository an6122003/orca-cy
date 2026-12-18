import { useEffect, useState } from 'react'
import { BellDot, Bot, ChevronRight, MessageSquare, UserPlus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { ActionPillApi } from '../../../../preload/api/window-ui/action-pill-api'
import type { ActionPillItem } from '../../../../shared/action-pill/action-pill-types'
import { ActionPillDetailView } from './ActionPillDetailView'

type PanelProps = { api: ActionPillApi; count: number }

/** The opened pill: what is waiting, one line each, then the picked item's content. */
export function ActionPillPanel({ api, count }: PanelProps): React.JSX.Element {
  const t = useTranslate()
  const [items, setItems] = useState<ActionPillItem[] | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  useEffect(() => {
    let disposed = false
    void api
      .list()
      .then((next) => {
        if (disposed) {
          return
        }
        setItems(next)
        // With one thing waiting, the click on the pill already chose it.
        setSelectedId((current) => current ?? (next.length === 1 ? (next[0]?.id ?? null) : null))
      })
      .catch(() => {
        if (!disposed) {
          setItems([])
        }
      })
    return () => {
      disposed = true
    }
  }, [api, count])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        void api.collapse()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [api])

  const selected = items?.find((item) => item.id === selectedId) ?? null
  const title =
    count === 1
      ? t('actionPill.collapsed.one', 'Action needed')
      : t('actionPill.collapsed.many', '{{count}} actions waiting', { count })

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-(--notice-border) bg-(--notice-surface) text-popover-foreground">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-(--notice-border) pr-1.5 pl-3">
        <BellDot className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{title}</span>
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={t('actionPill.close', 'Close')}
          onClick={() => void api.collapse()}
        >
          <X />
        </Button>
      </div>
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto">
        {selected ? (
          <ActionPillDetailView
            key={selected.id}
            api={api}
            item={selected}
            label={itemLabel(t, selected)}
            onBack={items && items.length > 1 ? () => setSelectedId(null) : null}
          />
        ) : (
          <ItemList items={items} onPick={setSelectedId} />
        )}
      </div>
    </div>
  )
}

function ItemList({
  items,
  onPick
}: {
  items: ActionPillItem[] | null
  onPick: (id: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  if (items === null) {
    return (
      <p className="px-3 py-3 text-[13px] text-muted-foreground">
        {t('actionPill.loading', 'Loading…')}
      </p>
    )
  }
  if (items.length === 0) {
    return (
      <p className="px-3 py-3 text-[13px] text-muted-foreground">
        {t('actionPill.empty', 'Nothing is waiting any more.')}
      </p>
    )
  }
  return (
    <ul className="flex flex-col p-1">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => onPick(item.id)}
            className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-[13px] outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <ItemIcon item={item} />
            <span className="min-w-0 flex-1 truncate">{itemLabel(t, item)}</span>
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  )
}

function ItemIcon({ item }: { item: ActionPillItem }): React.JSX.Element {
  const className = 'size-4 shrink-0 text-muted-foreground'
  if (item.kind === 'bot') {
    return <Bot className={className} aria-hidden />
  }
  if (item.kind === 'access') {
    return <UserPlus className={className} aria-hidden />
  }
  return <MessageSquare className={className} aria-hidden />
}

function itemLabel(t: Translate, item: ActionPillItem): string {
  if (item.kind === 'bot') {
    return t('actionPill.item.bot', '{{name}} needs you ({{count}})', {
      name: item.botName,
      count: item.count
    })
  }
  if (item.kind === 'access') {
    return t('actionPill.item.access', '{{person}} asks to use {{name}}', {
      person: item.person,
      name: item.botName
    })
  }
  return item.title || t('actionPill.item.untitled', 'Untitled chat')
}
