import { describe, expect, it } from 'vitest'
import {
  mergeComputerFolds,
  NO_COMPUTER_FOLDS,
  parseComputerFolds,
  withComputerFolded
} from './computer-folds'

describe('computer folds', () => {
  it('keeps each list’s choice per computer', () => {
    const folded = withComputerFolded(NO_COMPUTER_FOLDS, 'sessions', 'host-a', true)
    const both = withComputerFolded(folded, 'agents', 'host-a', false)
    expect(both).toEqual({ sessions: { 'host-a': true }, agents: { 'host-a': false } })
    expect(NO_COMPUTER_FOLDS).toEqual({ sessions: {}, agents: {} })
  })

  it('reads back what it stored and drops what it cannot read', () => {
    const stored = withComputerFolded(NO_COMPUTER_FOLDS, 'sessions', 'host-a', true)
    expect(parseComputerFolds(JSON.stringify(stored))).toEqual(stored)
    expect(parseComputerFolds('{"sessions":{"host-a":"yes","":true,"host-b":false}}')).toEqual({
      sessions: { 'host-b': false },
      agents: {}
    })
    expect(parseComputerFolds('not json')).toEqual(NO_COMPUTER_FOLDS)
    expect(parseComputerFolds(null)).toEqual(NO_COMPUTER_FOLDS)
  })

  it('lets a choice made before the stored folds loaded win', () => {
    const stored = parseComputerFolds('{"sessions":{"host-a":true,"host-b":true}}')
    const chosen = withComputerFolded(NO_COMPUTER_FOLDS, 'sessions', 'host-a', false)
    expect(mergeComputerFolds(stored, chosen).sessions).toEqual({
      'host-a': false,
      'host-b': true
    })
  })
})
