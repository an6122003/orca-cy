import type { MobileSessionTab } from './mobile-session-tabs'

/** A tab a chat opened (its browser strip), and the chat that Back returns to from it. */
export type MobileSessionTabReturn = {
  openedTabId: string
  returnTabId: string
}

/** The chat Back returns to: only while the tab it opened is shown and the chat is still open.
 *  Any other tab leaves the workspace on Back as usual. */
export function mobileSessionTabReturnTarget(
  tabReturn: MobileSessionTabReturn | null,
  activeTabId: string | null,
  tabs: readonly MobileSessionTab[]
): MobileSessionTab | null {
  if (!tabReturn || activeTabId !== tabReturn.openedTabId) {
    return null
  }
  return tabs.find((tab) => tab.id === tabReturn.returnTabId) ?? null
}
