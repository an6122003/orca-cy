// A bot's Needs you items, read from its items store as the Items panel reads them, and the person's
// answer posted with bots.items.owner.comment, the call Orca's item view makes.
import { randomUUID } from 'node:crypto'
import { botItemQuestionShape } from '../../shared/bots/bot-item-ask'
import { botItemWaitingAsk } from '../../shared/bots/bot-item-question-answers'
import { formatBotItemNumber, type BotItem } from '../../shared/bots/bot-items'
import type { ActionPillAnswer, ActionPillDetail } from '../../shared/action-pill/action-pill-types'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { botItemAnswerText, botItemPrompt, type BotItemAskView } from './action-pill-bot-item-view'
import type { ActionPillRpc } from './action-pill-rpc'

export type ActionPillBotItems = Pick<
  OrcaRuntimeService['botItems'],
  'needsYouCounts' | 'existingStore' | 'views' | 'eventsBefore' | 'chatTitleOf'
>

/** One Needs you item, as the pill's list names it. */
export type BotNeedsYouItem = {
  uid: string
  label: string
  title: string
  chatTitle: string | null
  since: number
}

// More than a panel shows; the rest still count and open from Orca.
const LIST_LIMIT = 25
// The asks an answer pairs with are recent: one page of the newest events holds them.
const EVENTS_PAGE = 80
const TEXT_LIMIT = 2_000

/** The bot's own Needs you items that are not snoozed, newest first; null when they can't be read. */
export async function listBotNeedsYouItems(
  botItems: ActionPillBotItems,
  botId: string,
  now: number
): Promise<BotNeedsYouItem[] | null> {
  try {
    const store = await botItems.existingStore(false)
    if (!store) {
      return null
    }
    const { items } = await store.list({
      botId,
      statuses: ['needs_you'],
      actsForAccounts: null,
      skipCounts: true,
      limit: LIST_LIMIT
    })
    return items
      .filter((item) => item.snoozedUntil === null || item.snoozedUntil <= now)
      .map((item) => ({
        uid: item.uid,
        label: formatBotItemNumber(item.number),
        title: item.title,
        chatTitle: botItems.chatTitleOf(item.chatId),
        since: Math.max(item.lastActivityAt, item.snoozedUntil ?? 0)
      }))
  } catch {
    return null
  }
}

async function readItem(
  botItems: ActionPillBotItems,
  botId: string,
  uid: string
): Promise<BotItem | null> {
  const store = await botItems.existingStore(false)
  const record = await store?.get(uid)
  if (!record || record.ownerBotId !== botId || record.status !== 'needs_you') {
    return null
  }
  const [view] = await botItems.views([record], false, true)
  return view ?? null
}

/** The ask the agent waits on: the one its replies pair with, else its Needs you question. */
async function waitingAsk(
  botItems: ActionPillBotItems,
  item: BotItem
): Promise<BotItemAskView | null> {
  const events = await botItems.eventsBefore(item.uid, 0, EVENTS_PAGE)
  const asked = botItemWaitingAsk(item, events)
  if (asked?.waiting) {
    const open = asked.answers.flatMap((answer, index) => (answer ? [] : [index]))
    return { askId: asked.askId, shape: asked.shape, open }
  }
  const { question } = item
  if (!question) {
    return null
  }
  const event = events.find((entry) => entry.id === question.eventId)
  const shape = event
    ? botItemQuestionShape(event.data)
    : { body: question.text, decisions: question.decisions ?? [] }
  return { askId: question.eventId, shape, open: shape.decisions.map((_, index) => index) }
}

export async function readBotItemDetail(
  botItems: ActionPillBotItems,
  botId: string,
  uid: string
): Promise<ActionPillDetail> {
  try {
    const item = await readItem(botItems, botId, uid)
    const ask = item ? await waitingAsk(botItems, item) : null
    if (ask && (ask.shape.decisions.length === 0 || ask.open.length > 0)) {
      return { kind: 'prompt', prompt: botItemPrompt(ask) }
    }
    const text = [item?.title, item?.description].filter(Boolean).join('\n\n')
    return { kind: 'open-only', ...(text ? { text: text.slice(0, TEXT_LIMIT) } : {}) }
  } catch {
    return { kind: 'open-only' }
  }
}

/** Posts the answer as Orca's item view does, naming the ask so one asked since refuses it. */
export async function answerBotItem(
  botItems: ActionPillBotItems,
  rpc: ActionPillRpc,
  botId: string,
  uid: string,
  answer: ActionPillAnswer
): Promise<boolean> {
  try {
    const item = await readItem(botItems, botId, uid)
    const ask = item ? await waitingAsk(botItems, item) : null
    const text = ask ? botItemAnswerText(ask, answer) : null
    if (!ask || !text) {
      return false
    }
    const result = await rpc('bots.items.owner.comment', {
      botId,
      item: uid,
      text,
      requestId: randomUUID(),
      questionId: ask.askId
    })
    return result.ok
  } catch {
    return false
  }
}
