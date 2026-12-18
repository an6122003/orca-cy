import { describe, expect, it } from 'vitest'
import { NO_COMPUTER_FOLDS, withComputerFolded } from '../sessions-view/computer-folds'
import { agentComputerToggle, agentListDisclosure } from './agent-computer-folds'
import type { AgentListSection } from './agent-list-model'
import { agentSectionDisclosureKey } from './agent-list-window'

const SECTIONS: Pick<AgentListSection, 'key' | 'kind' | 'hostId'>[] = [
  { key: 'host-a', kind: 'desktop', hostId: 'host-a' },
  { key: 'host-b', kind: 'desktop', hostId: 'host-b' },
  { key: 'working', kind: 'working' }
]

describe('agentListDisclosure', () => {
  it('opens or folds a computer’s section as kept, else asks the session’s choice', () => {
    const folds = withComputerFolded(NO_COMPUTER_FOLDS, 'agents', 'host-a', true)
    const disclosure = agentListDisclosure(SECTIONS, 'desktop', folds, () => true)
    expect(disclosure(agentSectionDisclosureKey('desktop', 'host-a'))).toBe(false)
    expect(disclosure(agentSectionDisclosureKey('desktop', 'host-b'))).toBe(true)
    expect(disclosure(agentSectionDisclosureKey('desktop', 'working'))).toBe(true)
  })

  it('leaves the Sessions list’s folds out of the Agents list', () => {
    const folds = withComputerFolded(NO_COMPUTER_FOLDS, 'sessions', 'host-a', true)
    const disclosure = agentListDisclosure(SECTIONS, 'status', folds, () => undefined)
    expect(disclosure(agentSectionDisclosureKey('status', 'host-a'))).toBeUndefined()
  })
})

describe('agentComputerToggle', () => {
  it('folds an open computer section and opens a folded one', () => {
    expect(agentComputerToggle({ open: true, section: SECTIONS[0] })).toEqual({
      hostId: 'host-a',
      folded: true
    })
    expect(agentComputerToggle({ open: false, section: SECTIONS[1] })).toEqual({
      hostId: 'host-b',
      folded: false
    })
    expect(agentComputerToggle({ open: true, section: SECTIONS[2] })).toBeNull()
  })
})
