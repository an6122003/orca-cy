import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createAtRestHistoryFollower } from './structured-agent-session-at-rest-history-follow'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

type Child = { position: string | null }

function setup(child: Child, file: { size: number }) {
  const request = vi.fn()
  const unwatch = vi.fn()
  const listeners: (() => void)[] = []
  const releaseIdle = vi.fn(async () => {
    child.position = null
  })
  const follower = createAtRestHistoryFollower({
    request,
    childJournalPosition: () => child.position,
    historyPath: async () => '/claude/projects/demo/session.jsonl',
    releaseIdle,
    watchFile: (_path, changed) => {
      listeners.push(changed)
      return unwatch
    },
    fileSize: async () => file.size,
    settleMs: 100
  })
  const write = async (bytes: number): Promise<void> => {
    file.size += bytes
    for (const changed of listeners) {
      changed()
    }
    await vi.advanceTimersByTimeAsync(100)
  }
  return { follower, request, releaseIdle, unwatch, write }
}

it('imports after each settled transcript change while no child runs', async () => {
  const { follower, request, unwatch, write } = setup({ position: null }, { size: 100 })
  follower.follow('chat-a')
  follower.follow('chat-a')
  await vi.advanceTimersByTimeAsync(0)
  expect(request).toHaveBeenCalledTimes(1)
  await write(40)
  expect(request).toHaveBeenCalledTimes(2)
  expect(request).toHaveBeenLastCalledWith('chat-a')
  follower.unfollow('chat-a')
  expect(unwatch).toHaveBeenCalledTimes(1)
})

it('stops an idle child once the transcript grows while the journal stands still', async () => {
  const child: Child = { position: 'e:4' }
  const { follower, request, releaseIdle, write } = setup(child, { size: 100 })
  follower.follow('chat-a')
  await vi.advanceTimersByTimeAsync(0)
  expect(request).not.toHaveBeenCalled()
  await write(80)
  expect(releaseIdle).toHaveBeenCalledWith('chat-a')
  expect(request).toHaveBeenCalledWith('chat-a')
  follower.unfollow('chat-a')
})

it('keeps the child when the growth is its own: the journal moved too', async () => {
  const child: Child = { position: 'e:4' }
  const { follower, releaseIdle, write } = setup(child, { size: 100 })
  follower.follow('chat-a')
  await vi.advanceTimersByTimeAsync(0)
  child.position = 'e:9'
  await write(80)
  child.position = 'e:12'
  await write(80)
  expect(releaseIdle).not.toHaveBeenCalled()
  follower.unfollow('chat-a')
})

it('on showing the chat again, imports what another app wrote while it was hidden', async () => {
  const child: Child = { position: 'e:4' }
  const file = { size: 100 }
  const { follower, request, releaseIdle } = setup(child, file)
  follower.follow('chat-a')
  await vi.advanceTimersByTimeAsync(0)
  follower.unfollow('chat-a')
  file.size += 120
  follower.follow('chat-a')
  await vi.advanceTimersByTimeAsync(0)
  expect(releaseIdle).toHaveBeenCalledWith('chat-a')
  expect(request).toHaveBeenCalledWith('chat-a')
  follower.unfollow('chat-a')
})

it('checks again at once when a shown chat is shown once more', async () => {
  const { follower, request } = setup({ position: null }, { size: 100 })
  follower.follow('chat-a')
  await vi.advanceTimersByTimeAsync(0)
  expect(request).toHaveBeenCalledTimes(1)
  follower.follow('chat-a')
  await vi.advanceTimersByTimeAsync(0)
  expect(request).toHaveBeenCalledTimes(2)
  follower.unfollow('chat-a')
})
