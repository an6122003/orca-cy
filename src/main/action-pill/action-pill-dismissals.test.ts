import { describe, expect, it, vi } from 'vitest'
import {
  ActionPillDismissals,
  DISMISSAL_TTL_MS,
  MAX_DISMISSALS,
  isDismissed,
  readDismissals,
  withDismissal,
  type ActionPillDismissalFile
} from './action-pill-dismissals'

const NOW = 10 * DISMISSAL_TTL_MS

function memoryFile(saved: unknown): ActionPillDismissalFile & { writes: string[] } {
  const writes: string[] = []
  return {
    writes,
    read: async () => saved,
    write: async (content) => {
      writes.push(content)
    }
  }
}

describe('action pill dismissals', () => {
  it('reads the saved hides, skipping malformed and outdated ones', () => {
    const raw = {
      hidden: [
        { key: 'agent:a', revision: 'waiting:1', at: NOW - 5 },
        { key: 'agent:b', revision: 'waiting:2', at: NOW - DISMISSAL_TTL_MS - 1 },
        { key: '', revision: 'x', at: NOW },
        { key: 'agent:c', revision: 3, at: NOW },
        { key: 'agent:d', revision: 'r', at: Number.NaN },
        null,
        'agent:e'
      ]
    }
    expect(readDismissals(raw, NOW)).toEqual([
      { key: 'agent:a', revision: 'waiting:1', at: NOW - 5 }
    ])
    expect(readDismissals(null, NOW)).toEqual([])
    expect(readDismissals({ hidden: 'nope' }, NOW)).toEqual([])
  })

  it('keeps one hide per item, the newest, and only the most recent within the cap', () => {
    const first = withDismissal([], { key: 'agent:a', revision: 'r1', at: NOW - 2 }, NOW)
    const second = withDismissal(first, { key: 'agent:a', revision: 'r2', at: NOW - 1 }, NOW)
    expect(second).toEqual([{ key: 'agent:a', revision: 'r2', at: NOW - 1 }])
    expect(isDismissed(second, 'agent:a', 'r2')).toBe(true)
    // A new wait in the same pane is a new revision, so it shows.
    expect(isDismissed(second, 'agent:a', 'r1')).toBe(false)
    let many = second
    for (let index = 0; index < MAX_DISMISSALS + 5; index += 1) {
      many = withDismissal(many, { key: `bot:${index}`, revision: '1', at: NOW + index }, NOW)
    }
    expect(many).toHaveLength(MAX_DISMISSALS)
    expect(isDismissed(many, 'agent:a', 'r2')).toBe(false)
    expect(isDismissed(many, `bot:${MAX_DISMISSALS + 4}`, '1')).toBe(true)
  })

  it('keeps hides across a restart through its file', async () => {
    const file = memoryFile(undefined)
    const before = new ActionPillDismissals(file, () => NOW)
    await before.load()
    await before.hide('agent:a', 'waiting:1')
    expect(before.hidden('agent:a', 'waiting:1')).toBe(true)

    const after = new ActionPillDismissals(
      memoryFile(JSON.parse(file.writes.at(-1) ?? '')),
      () => NOW
    )
    expect(after.hidden('agent:a', 'waiting:1')).toBe(false)
    await after.load()
    expect(after.hidden('agent:a', 'waiting:1')).toBe(true)
    expect(after.hidden('agent:a', 'waiting:2')).toBe(false)
  })

  it('keeps a hide made before the saved ones finished loading', async () => {
    const store = new ActionPillDismissals(
      memoryFile({ hidden: [{ key: 'agent:old', revision: 'r', at: NOW - 1 }] }),
      () => NOW
    )
    await store.hide('agent:new', 'r')
    await store.load()
    expect(store.hidden('agent:new', 'r')).toBe(true)
    expect(store.hidden('agent:old', 'r')).toBe(true)
  })

  it('stays usable when the file cannot be read or written', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const store = new ActionPillDismissals(
      {
        read: async () => {
          throw new Error('ENOENT')
        },
        write: async () => {
          throw new Error('EACCES')
        }
      },
      () => NOW
    )
    await store.load()
    await store.hide('agent:a', 'r')
    expect(store.hidden('agent:a', 'r')).toBe(true)
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })
})
