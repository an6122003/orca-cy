import type { RuntimeMobileSessionBrowserTab } from '../../../../shared/remote-runtime/session-graph/runtime-mobile-session-tab-contracts'

/** A page's session-row agent fields: the mark while an agent drives it, and the chat that
 *  drove it last. */
export type BrowserPageAgentRowFields = Pick<
  RuntimeMobileSessionBrowserTab,
  'agentDriving' | 'agentSessionId'
>

/** The chat whose agent last drove each page. It outlives the agent's idle window, so a phone
 *  reading that chat still finds the page; another agent driving the page replaces it, closing
 *  drops it. */
export class BrowserAgentPageSessions {
  private readonly byPage = new Map<string, string>()

  /** The agent now driving the page, undefined when no chat named it; true when the page's chat
   *  changed. */
  record(browserPageId: string, agentSessionId: string | undefined): boolean {
    if (this.byPage.get(browserPageId) === agentSessionId) {
      return false
    }
    if (agentSessionId) {
      this.byPage.set(browserPageId, agentSessionId)
    } else {
      // An agent no chat named drives it now: the last chat no longer does.
      this.byPage.delete(browserPageId)
    }
    return true
  }

  forget(browserPageId: string): void {
    this.byPage.delete(browserPageId)
  }

  rowFields(browserPageId: string, driving: boolean): BrowserPageAgentRowFields {
    const agentSessionId = this.byPage.get(browserPageId)
    return {
      ...(driving ? { agentDriving: true as const } : {}),
      ...(agentSessionId ? { agentSessionId } : {})
    }
  }
}
