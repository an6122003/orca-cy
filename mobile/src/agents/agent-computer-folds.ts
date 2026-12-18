import type { ComputerFolds } from '../sessions-view/computer-folds'
import { getDisclosureChoice } from '../worktree/agent-lineage/agent-child-disclosure'
import type { AgentListGroupBy, AgentListSection } from './agent-list-model'
import { agentSectionDisclosureKey } from './agent-list-window'

// A computer's own section of the Agents list (grouped by Computer, or one last seen) opens and
// folds as the person last left it, across launches; other sections keep this session's choice.

/** The list's disclosure: a computer's section reads its kept fold first. */
export function agentListDisclosure(
  sections: readonly Pick<AgentListSection, 'key' | 'kind' | 'hostId'>[],
  groupBy: AgentListGroupBy,
  folds: ComputerFolds,
  fallback: (key: string) => boolean | undefined = getDisclosureChoice
): (key: string) => boolean | undefined {
  const hostByKey = new Map<string, string>()
  for (const section of sections) {
    if (section.kind === 'desktop' && section.hostId) {
      hostByKey.set(agentSectionDisclosureKey(groupBy, section.key), section.hostId)
    }
  }
  return (key) => {
    const hostId = hostByKey.get(key)
    const folded = hostId === undefined ? undefined : folds.agents[hostId]
    return folded === undefined ? fallback(key) : !folded
  }
}

/** The computer a header tap folds or opens, with its new fold; null for other sections. */
export function agentComputerToggle(entry: {
  open: boolean
  section: Pick<AgentListSection, 'kind' | 'hostId'>
}): { hostId: string; folded: boolean } | null {
  const { kind, hostId } = entry.section
  return kind === 'desktop' && hostId ? { hostId, folded: entry.open } : null
}
