// While the private action pill is on, a banner about something waiting on the person names nothing:
// banners show during screen sharing too, and the pill is where the details are.
import { isAgentNeedsInputAlert } from '../../shared/notifications/mobile-push-alert'
import type {
  NotificationDispatchRequest,
  NotificationSettings
} from '../../shared/notifications/notification-settings-types'

/** Ids of a bot's "asked you" notice, which puts an item in its Needs you. */
export const BOT_ITEM_ASK_NOTICE_PREFIX = 'bot-item-ask:'

type PrivacySettings = Partial<Pick<NotificationSettings, 'privateActionPill'>> | undefined
type Translate = (key: string, fallback: string) => string

const english: Translate = (_key, fallback) => fallback

/** A permission, question or input wait: what the pill counts for an agent. */
export function hidesAgentPromptDetails(
  settings: PrivacySettings,
  request: Pick<
    NotificationDispatchRequest,
    'source' | 'agentState' | 'agentPendingPrompt' | 'structuredOrigin'
  >
): boolean {
  return (
    settings?.privateActionPill === true &&
    request.source === 'agent-task-complete' &&
    (isAgentNeedsInputAlert(request.source, request.agentState) ||
      request.agentPendingPrompt !== undefined ||
      request.structuredOrigin?.cause.kind === 'prompt')
  )
}

function hidesOwnerNoticeDetails(settings: PrivacySettings, noticeId: string): boolean {
  return settings?.privateActionPill === true && noticeId.startsWith(BOT_ITEM_ASK_NOTICE_PREFIX)
}

/** A bot's owner notice as its desktop banner shows it; the pill and the phone keep the details. */
export function ownerNoticeBanner(
  settings: PrivacySettings,
  notice: { id: string; title: string; body: string },
  surface?: { translateNotification?(key: string, fallback: string): string }
): { title: string; body: string } {
  return hidesOwnerNoticeDetails(settings, notice.id)
    ? privateActionNotificationText(
        (key, fallback) => surface?.translateNotification?.(key, fallback) ?? fallback
      )
    : { title: notice.title, body: notice.body }
}

export function privateActionNotificationText(translate: Translate = english): {
  title: string
  body: string
} {
  return {
    title: translate('notifications.privateActionPill.title', 'Orca: action needed'),
    body: translate(
      'notifications.privateActionPill.body',
      'Something is waiting for you. Open the action pill to see it.'
    )
  }
}
