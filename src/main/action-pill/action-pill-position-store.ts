// The pill's remembered spots, one small file in the profile's data folder.
import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  NO_SAVED_PILL_POSITIONS,
  readSavedPillPositions,
  type SavedPillPositions
} from './action-pill-placement'

const POSITION_FILE = 'action-pill-position.json'

export type ActionPillPositionStore = {
  read(): Promise<SavedPillPositions>
  write(saved: SavedPillPositions): Promise<void>
}

export function actionPillPositionFile(userDataPath: string): ActionPillPositionStore {
  const path = join(userDataPath, POSITION_FILE)
  return {
    read: async () => {
      try {
        return readSavedPillPositions(JSON.parse(await readFile(path, 'utf8')))
      } catch {
        // Missing or unreadable: the pill starts at its default spot.
        return NO_SAVED_PILL_POSITIONS
      }
    },
    write: async (saved) => {
      const temporary = `${path}.${process.pid}.tmp`
      await writeFile(temporary, JSON.stringify(saved), { mode: 0o600 })
      await rename(temporary, path)
    }
  }
}
