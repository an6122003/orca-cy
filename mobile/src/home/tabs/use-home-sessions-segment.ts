import { useCallback } from 'react'
import {
  setHomeAgentsMode,
  useHomeAgentsMode,
  type HomeAgentsMode
} from '../../sessions-view/home-agents-mode-store'

export type HomeSessionsSegment = HomeAgentsMode

/** The tab opens on the segment last picked on this phone; Feed's "See all" on its agents opens Agents. */
export function useHomeSessionsSegment(openTab: () => void) {
  const segment = useHomeAgentsMode()
  const seeAllAgents = useCallback(() => {
    setHomeAgentsMode('agents')
    openTab()
  }, [openTab])
  return { segment, setSegment: setHomeAgentsMode, seeAllAgents }
}
