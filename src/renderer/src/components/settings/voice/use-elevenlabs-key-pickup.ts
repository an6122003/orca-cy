import { useEffect, useRef, useState } from 'react'

// ElevenLabs keys are "sk_" and 40+ hex digits; anything else on the clipboard is left alone.
const ELEVENLABS_KEY = /^sk_[a-f0-9]{40,}$/
const MAX_CLIPBOARD_BYTES = 1024

export function looksLikeElevenLabsKey(text: string): boolean {
  return ELEVENLABS_KEY.test(text.trim())
}

export type ElevenLabsKeyPickup = {
  /** Call right after opening ElevenLabs' key page: the next return to Orca reads the clipboard once. */
  awaitCopy: () => void
  waiting: boolean
  /** The last return found no key on the clipboard. */
  missed: boolean
  /** Typing or pasting wins over a pending read. */
  cancel: () => void
}

/** Picks up a key the user copied on ElevenLabs' page when they come back to Orca. */
export function useElevenLabsKeyPickup(
  open: boolean,
  onKey: (key: string) => void
): ElevenLabsKeyPickup {
  const [waiting, setWaiting] = useState(false)
  const [missed, setMissed] = useState(false)
  const reads = useRef(0)
  const onKeyRef = useRef(onKey)
  useEffect(() => {
    onKeyRef.current = onKey
  })

  useEffect(() => {
    if (!open || !waiting) {
      return
    }
    const onFocus = (): void => {
      // One read per opening of the page, whatever it finds.
      setWaiting(false)
      const read = ++reads.current
      void window.api.ui
        .readClipboardText({ maxBytes: MAX_CLIPBOARD_BYTES })
        .then((text) => {
          if (read !== reads.current) {
            return
          }
          if (looksLikeElevenLabsKey(text)) {
            onKeyRef.current(text.trim())
          } else {
            setMissed(true)
          }
        })
        .catch(() => setMissed(true))
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [open, waiting])

  useEffect(
    () => () => {
      reads.current++
    },
    []
  )

  return {
    awaitCopy: () => {
      reads.current++
      setMissed(false)
      setWaiting(true)
    },
    waiting: open && waiting,
    missed: open && missed,
    cancel: () => {
      reads.current++
      setWaiting(false)
      setMissed(false)
    }
  }
}
