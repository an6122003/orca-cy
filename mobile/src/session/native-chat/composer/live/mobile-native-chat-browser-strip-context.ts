import { createContext } from 'react'
import type { MobileBrowserTab } from '../../../tabs/mobile-session-tabs'

export type MobileNativeChatBrowserStripModel = {
  /** The Orca browser tab the open chat's agent drives, or drove last. */
  tab: MobileBrowserTab
  /** The workspace the phone cached the page's frames under, for a still of it. */
  worktreeId: string
  /** Opens the tab's full live view. */
  open: () => void
}

// The session screen provides it; a chat with no driven tab, or a screen outside a session,
// holds null.
export const MobileNativeChatBrowserStripContext =
  createContext<MobileNativeChatBrowserStripModel | null>(null)
