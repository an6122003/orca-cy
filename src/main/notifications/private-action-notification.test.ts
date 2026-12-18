import { describe, expect, it } from 'vitest'
import type { NotificationDispatchRequest } from '../../shared/notifications/notification-settings-types'
import {
  BOT_ITEM_ASK_NOTICE_PREFIX,
  hidesAgentPromptDetails,
  ownerNoticeBanner,
  privateActionNotificationText
} from './private-action-notification'

const on = { privateActionPill: true }
const off = { privateActionPill: false }

describe('private action notifications', () => {
  it('hides an agent banner only for a wait on the person while the pill is on', () => {
    const permission: Pick<NotificationDispatchRequest, 'source' | 'agentState'> = {
      source: 'agent-task-complete',
      agentState: 'blocked'
    }
    expect(hidesAgentPromptDetails(on, permission)).toBe(true)
    expect(hidesAgentPromptDetails(off, permission)).toBe(false)
    expect(hidesAgentPromptDetails(on, { source: 'agent-task-complete', agentState: 'done' })).toBe(
      false
    )
    expect(hidesAgentPromptDetails(on, { source: 'terminal-bell' })).toBe(false)
  })

  it('names nothing in a bot ask banner while the pill is on', () => {
    const notice = {
      id: `${BOT_ITEM_ASK_NOTICE_PREFIX}item:1`,
      title: 'Helper asked you',
      body: '#12 Private title'
    }
    expect(ownerNoticeBanner(on, notice)).toEqual(privateActionNotificationText())
    expect(ownerNoticeBanner(off, notice)).toEqual({ title: notice.title, body: notice.body })
    expect(ownerNoticeBanner(on, { ...notice, id: 'bot-run-failed:1' }).title).toBe(notice.title)
  })
})
