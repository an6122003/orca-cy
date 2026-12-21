// @vitest-environment happy-dom
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { looksLikeElevenLabsKey, useElevenLabsKeyPickup } from './use-elevenlabs-key-pickup'

// Fake, made-up key shape: never a real key.
const FAKE_KEY = `sk_${'0a'.repeat(24)}`

function stubClipboard(text: string): ReturnType<typeof vi.fn> {
  const readClipboardText = vi.fn(() => Promise.resolve(text))
  vi.stubGlobal('api', { ui: { readClipboardText } })
  return readClipboardText
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('looksLikeElevenLabsKey', () => {
  it('takes only an ElevenLabs key shape', () => {
    expect(looksLikeElevenLabsKey(`  ${FAKE_KEY}\n`)).toBe(true)
    expect(looksLikeElevenLabsKey('sk-proj-abc')).toBe(false)
    expect(looksLikeElevenLabsKey('hello there')).toBe(false)
  })
})

describe('useElevenLabsKeyPickup', () => {
  it('reads the clipboard once on return and hands over a copied key', async () => {
    const read = stubClipboard(`${FAKE_KEY}\n`)
    const onKey = vi.fn()
    const { result } = renderHook(() => useElevenLabsKeyPickup(true, onKey))
    act(() => result.current.awaitCopy())
    expect(result.current.waiting).toBe(true)
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await waitFor(() => expect(onKey).toHaveBeenCalledWith(FAKE_KEY))
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    expect(read).toHaveBeenCalledTimes(1)
    expect(result.current.waiting).toBe(false)
  })

  it('says so when no key was copied', async () => {
    stubClipboard('some other text')
    const onKey = vi.fn()
    const { result } = renderHook(() => useElevenLabsKeyPickup(true, onKey))
    act(() => result.current.awaitCopy())
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await waitFor(() => expect(result.current.missed).toBe(true))
    expect(onKey).not.toHaveBeenCalled()
  })

  it('never reads the clipboard unless the key page was opened', () => {
    const read = stubClipboard(FAKE_KEY)
    renderHook(() => useElevenLabsKeyPickup(true, vi.fn()))
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    expect(read).not.toHaveBeenCalled()
  })
})
