import type { MobileBrowserTab, MobileSessionTab } from '../../../tabs/mobile-session-tabs'

/** The Orca browser tab a chat's strip shows. Of the tabs the chat's agent drove (rows name its
 *  Orca session id, which its agent's CLI sends as ORCA_AGENT_SESSION_ID): the one it drives now,
 *  else the one this screen last saw it drive, else the first in tab order. Null when its agent
 *  drove none. */
export function selectMobileChatBrowserTab(
  tabs: readonly MobileSessionTab[],
  chatSessionId: string | null,
  lastDrivenTabId: string | null = null
): MobileBrowserTab | null {
  if (!chatSessionId) {
    return null
  }
  const driven = tabs.filter(
    (tab): tab is MobileBrowserTab => tab.type === 'browser' && tab.agentSessionId === chatSessionId
  )
  return (
    driven.find((tab) => tab.agentDriving === true) ??
    driven.find((tab) => tab.id === lastDrivenTabId) ??
    driven[0] ??
    null
  )
}

/** The page's site for the strip: an http(s) address's host without `www.`; blank for any other
 *  page. */
export function mobileBrowserTabHost(url: string): string {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return ''
    }
    return parsed.hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}
