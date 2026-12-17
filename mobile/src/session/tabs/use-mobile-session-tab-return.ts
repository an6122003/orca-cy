import { useCallback, useState } from 'react'
import { useBackClaim } from '../../navigation/use-back-claim'
import type { MobileSessionTab } from './mobile-session-tabs'
import {
  mobileSessionTabReturnTarget,
  type MobileSessionTabReturn
} from './mobile-session-tab-return'

type TabReturnDeps = {
  activeSessionTabId: string | null
  sessionTabs: readonly MobileSessionTab[]
  switchSessionTab: (tab: MobileSessionTab) => void
  requestLeaveSession: () => void
}

/** Back from a tab a chat opened (its browser strip) goes back to that chat, from the header's
 *  back button and the system Back alike, instead of leaving the workspace. */
export function useMobileSessionTabReturn({
  activeSessionTabId,
  sessionTabs,
  switchSessionTab,
  requestLeaveSession
}: TabReturnDeps) {
  const [tabReturn, setTabReturn] = useState<MobileSessionTabReturn | null>(null)
  const target = mobileSessionTabReturnTarget(tabReturn, activeSessionTabId, sessionTabs)
  const returnToChat = useCallback((): boolean => {
    if (!target) {
      return false
    }
    setTabReturn(null)
    switchSessionTab(target)
    return true
  }, [target, switchSessionTab])
  // Claimed after the session's own leave claim, so it runs first while a return is open.
  useBackClaim(target ? returnToChat : null)
  const leaveOrReturn = useCallback(() => {
    if (!returnToChat()) {
      requestLeaveSession()
    }
  }, [returnToChat, requestLeaveSession])
  const openSessionTabFrom = useCallback(
    (returnTabId: string, tab: MobileSessionTab) => {
      setTabReturn({ openedTabId: tab.id, returnTabId })
      switchSessionTab(tab)
    },
    [switchSessionTab]
  )
  return { requestLeaveSession: leaveOrReturn, openSessionTabFrom }
}
