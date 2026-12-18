import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { mainHttpFetchMock } = vi.hoisted(() => ({ mainHttpFetchMock: vi.fn() }))
vi.mock('../../network/http-client', () => ({
  getMainHttpClient: () => ({ fetch: mainHttpFetchMock, proxySession: () => null })
}))

import { fetchReleaseFeedTags } from './updater-release-feed-fetch'

const FORK_RELEASES = 'https://github.com/an6122003/orca-cy/releases'
const entry = (href: string, updated = '2026-12-01T10:00:00Z'): string =>
  `<entry><updated>${updated}</updated><link href="${href}"/></entry>`
const ENTRY = entry(`${FORK_RELEASES}/tag/v1.4.300-cy.1`)
const encoder = new TextEncoder()

const FEED = ['<feed>', ENTRY, '</feed>']
const PARSED = [
  { tag: 'v1.4.300-cy.1', version: '1.4.300-cy.1', releasedAt: Date.parse('2026-12-01T10:00:00Z') }
]

// Headers after firstByteMs, then one chunk every chunkGapMs; aborting errors the body like
// net.fetch. With stall, the body never closes after the last chunk.
function feedResponse(chunks: string[], firstByteMs: number, chunkGapMs: number, stall = false) {
  return (_url: string, { signal }: { signal: AbortSignal }) =>
    new Promise<Response>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      setTimeout(() => {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            signal.addEventListener('abort', () => controller.error(signal.reason), {
              once: true
            })
            chunks.forEach((chunk, index) => {
              setTimeout(() => {
                if (signal.aborted) {
                  return
                }
                controller.enqueue(encoder.encode(chunk))
                if (index === chunks.length - 1 && !stall) {
                  controller.close()
                }
              }, chunkGapMs * index)
            })
          }
        })
        resolve(new Response(body))
      }, firstByteMs)
    })
}

describe('fetchReleaseFeedTags', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // Route platform timeouts through the fake clock.
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const controller = new AbortController()
      setTimeout(() => controller.abort(new DOMException('timed out', 'TimeoutError')), ms)
      return controller.signal
    })
    mainHttpFetchMock.mockReset()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('reads a feed that keeps arriving after the per-request timeout', async () => {
    mainHttpFetchMock.mockImplementation(
      feedResponse(['<feed>', ENTRY, '', '', '', '', '</feed>'], 2_700, 1_000)
    )
    const result = fetchReleaseFeedTags()
    await vi.advanceTimersByTimeAsync(10_000)
    await expect(result).resolves.toEqual(PARSED)
  })

  it('waits past the stall timeout for a slow first byte', async () => {
    mainHttpFetchMock.mockImplementation(feedResponse(FEED, 9_000, 100))
    const result = fetchReleaseFeedTags()
    await vi.advanceTimersByTimeAsync(10_000)
    await expect(result).resolves.toEqual(PARSED)
    expect(mainHttpFetchMock).toHaveBeenCalledTimes(1)
  })

  it('retries a mid-body stall and a network error', async () => {
    mainHttpFetchMock
      .mockImplementationOnce(feedResponse(['<feed>'], 100, 100, true))
      .mockRejectedValueOnce(new TypeError('net::ERR_CONNECTION_RESET'))
      .mockImplementationOnce(feedResponse(FEED, 100, 100))
    const result = fetchReleaseFeedTags()
    await vi.advanceTimersByTimeAsync(8_000)
    await expect(result).resolves.toEqual(PARSED)
    expect(mainHttpFetchMock).toHaveBeenCalledTimes(3)
  })

  it('gives up at the total deadline when every attempt stalls', async () => {
    mainHttpFetchMock.mockImplementation(feedResponse(['<feed>'], 3_000, 100, true))
    const result = fetchReleaseFeedTags()
    let settled = false
    void result.then(() => (settled = true))
    await vi.advanceTimersByTimeAsync(14_900)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(200)
    await expect(result).resolves.toBeNull()
    expect(mainHttpFetchMock).toHaveBeenCalledTimes(2)
  })

  it('retries a server error', async () => {
    mainHttpFetchMock
      .mockResolvedValueOnce(new Response('busy', { status: 503 }))
      .mockImplementationOnce(feedResponse(FEED, 100, 100))
    const result = fetchReleaseFeedTags()
    await vi.advanceTimersByTimeAsync(1_000)
    await expect(result).resolves.toEqual(PARSED)
    expect(mainHttpFetchMock).toHaveBeenCalledTimes(2)
  })

  it('reads the fork feed, keeps only its cy releases and lists them newest first', async () => {
    const feed = [
      '<feed>',
      entry(`${FORK_RELEASES}/tag/v1.4.214-cy.5`),
      entry(`${FORK_RELEASES}/tag/v1.4.220-cy.1`),
      entry(`${FORK_RELEASES}/tag/v1.4.214-cy.10`),
      entry(`${FORK_RELEASES}/tag/v1.4.221`),
      entry(`${FORK_RELEASES}/tag/v1.4.221-rc.1`),
      entry(`${FORK_RELEASES}/tag/v1.4.221-local.1797335919266.d2de760b2219`),
      entry('https://github.com/stablyai/orca/releases/tag/v1.4.230-cy.1'),
      '</feed>'
    ]
    mainHttpFetchMock.mockImplementation(feedResponse(feed, 0, 0))
    const result = fetchReleaseFeedTags()
    await vi.advanceTimersByTimeAsync(100)
    const tags = await result
    expect(mainHttpFetchMock).toHaveBeenCalledWith(`${FORK_RELEASES}.atom`, expect.anything())
    expect(tags?.map((tag) => tag.tag)).toEqual([
      'v1.4.220-cy.1',
      'v1.4.214-cy.10',
      'v1.4.214-cy.5'
    ])
  })

  it('does not retry a client error and releases its body', async () => {
    const res = new Response('missing', { status: 404 })
    mainHttpFetchMock.mockResolvedValue(res)
    await expect(fetchReleaseFeedTags()).resolves.toBeNull()
    expect(mainHttpFetchMock).toHaveBeenCalledTimes(1)
    expect(res.bodyUsed).toBe(true)
  })
})
