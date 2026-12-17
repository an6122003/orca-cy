import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { triggerSelection } from '../../../../platform/haptics/haptics'
import type { MobileSessionController } from '../../../use-mobile-session-controller'
import { selectMobileChatBrowserTab } from './mobile-chat-browser-tab'
import {
  MobileNativeChatBrowserStripContext,
  type MobileNativeChatBrowserStripModel
} from './mobile-native-chat-browser-strip-context'

/** The Orca browser tab the open chat's agent drives, for the strip above the chat's composer. */
export function MobileNativeChatBrowserStripProvider({
  controller,
  children
}: {
  controller: MobileSessionController
  children: React.ReactNode
}): React.JSX.Element {
  const active = controller.activeSessionTab
  // Only a structured chat's agent names its chat: its ORCA_AGENT_SESSION_ID is this tab's
  // session id. A terminal agent's CLI names none, so its chat shows no strip.
  const chatSessionId = active?.type === 'agent-session' ? active.sessionId : null
  const chatTabId = active?.type === 'agent-session' ? active.id : null
  const [lastDrivenTabId, setLastDrivenTabId] = useState<string | null>(null)
  const tab = useMemo(
    () => selectMobileChatBrowserTab(controller.sessionTabs, chatSessionId, lastDrivenTabId),
    [controller.sessionTabs, chatSessionId, lastDrivenTabId]
  )
  const drivenNow = tab?.agentDriving === true ? tab.id : null
  useEffect(() => {
    if (drivenNow) {
      setLastDrivenTabId(drivenNow)
    }
  }, [drivenNow])
  // The controller is rebuilt each render; a tap switches with this render's handlers.
  const latestController = useRef(controller)
  useLayoutEffect(() => {
    latestController.current = controller
  })
  const { worktreeId } = controller
  const value = useMemo((): MobileNativeChatBrowserStripModel | null => {
    if (!tab || !chatTabId) {
      return null
    }
    return {
      tab,
      worktreeId,
      open: () => {
        // A tab the person picked, as the sidebar's pick buzzes; Back from it returns here.
        triggerSelection()
        latestController.current.openSessionTabFrom(chatTabId, tab)
      }
    }
  }, [tab, worktreeId, chatTabId])
  return (
    <MobileNativeChatBrowserStripContext.Provider value={value}>
      {children}
    </MobileNativeChatBrowserStripContext.Provider>
  )
}
