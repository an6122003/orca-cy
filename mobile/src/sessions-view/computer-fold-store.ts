import { useSyncExternalStore } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  mergeComputerFolds,
  NO_COMPUTER_FOLDS,
  parseComputerFolds,
  withComputerFolded,
  type ComputerFoldList,
  type ComputerFolds
} from './computer-folds'

// The computers folded in the Agents tab, kept on this phone across launches, as the host list
// keeps its Sessions or Workspaces choice per computer.

const STORAGE_KEY = 'orca.home.computerFolds'

let folds: ComputerFolds = NO_COMPUTER_FOLDS
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function notify(): void {
  listeners.forEach((listener) => listener())
}

function load(): void {
  loading ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      folds = mergeComputerFolds(parseComputerFolds(raw), folds)
      notify()
    })
    .catch(() => {})
}

function subscribe(listener: () => void): () => void {
  load()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function setComputerFolded(list: ComputerFoldList, hostId: string, folded: boolean): void {
  folds = withComputerFolded(folds, list, hostId, folded)
  notify()
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(folds)).catch(() => {})
}

const readFolds = (): ComputerFolds => folds

/** Every kept fold; a new value whenever one changes. */
export function useComputerFolds(): ComputerFolds {
  return useSyncExternalStore(subscribe, readFolds, readFolds)
}

/** Whether the person folded this computer away in that list. */
export function useComputerFolded(list: ComputerFoldList, hostId: string): boolean {
  const read = () => folds[list][hostId] === true
  return useSyncExternalStore(subscribe, read, read)
}
