// Which computers a phone folds away in the Agents tab with several computers: their Sessions
// block, and their section of the Agents list. Each list keeps its own choice per computer.

export type ComputerFoldList = 'sessions' | 'agents'

/** Per list, each computer's kept choice: true folded, false open. */
export type ComputerFolds = Readonly<Record<ComputerFoldList, Readonly<Record<string, boolean>>>>

export const NO_COMPUTER_FOLDS: ComputerFolds = { sessions: {}, agents: {} }

function readChoices(value: unknown): Record<string, boolean> {
  const choices: Record<string, boolean> = {}
  if (value && typeof value === 'object') {
    for (const [hostId, folded] of Object.entries(value)) {
      if (hostId !== '' && typeof folded === 'boolean') {
        choices[hostId] = folded
      }
    }
  }
  return choices
}

/** The folds as stored; anything it can't read is left out. */
export function parseComputerFolds(raw: string | null): ComputerFolds {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null
    if (value && typeof value === 'object') {
      return {
        sessions: readChoices('sessions' in value ? value.sessions : null),
        agents: readChoices('agents' in value ? value.agents : null)
      }
    }
  } catch {
    // An unreadable entry folds nothing.
  }
  return NO_COMPUTER_FOLDS
}

/** `folds` with one computer folded or opened in one list. */
export function withComputerFolded(
  folds: ComputerFolds,
  list: ComputerFoldList,
  hostId: string,
  folded: boolean
): ComputerFolds {
  return list === 'sessions'
    ? { ...folds, sessions: { ...folds.sessions, [hostId]: folded } }
    : { ...folds, agents: { ...folds.agents, [hostId]: folded } }
}

/** The stored folds read after the person already chose some: their choices win. */
export function mergeComputerFolds(stored: ComputerFolds, chosen: ComputerFolds): ComputerFolds {
  return {
    sessions: { ...stored.sessions, ...chosen.sessions },
    agents: { ...stored.agents, ...chosen.agents }
  }
}
