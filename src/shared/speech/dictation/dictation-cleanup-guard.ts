// Keeps the cleanup an edit of what was said: a reply that answers, follows, translates or adds to the
// dictation is refused, and the text lands as heard.

// Cleanup only drops fillers and taken-back words, so it seldom grows; a little room covers spelled-out
// numbers turned into words and fixed names.
const MAX_GROWTH_RATIO = 1.3
const MAX_GROWTH_WORDS = 4
// Share of the reply's words that must come from the dictation or the user's terms.
const MIN_KEPT_SHARE = 0.75
// Short replies are judged word by word; one stray word in three is already an answer.
const SHORT_REPLY_WORDS = 3

/** Lower-case words with accents removed, so a fixed accent (Vietnamese diacritics) still matches. */
export function dictationWords(text: string): string[] {
  return (
    text
      .normalize('NFD')
      .replace(/\p{M}+/gu, '')
      .replace(/đ/gu, 'd')
      .replace(/Đ/gu, 'D')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  )
}

// Spoken numbers become digits, so a digit counts as kept.
function isNumber(word: string): boolean {
  return /^\p{N}+$/u.test(word)
}

/** Whether `cleaned` is an edit of `heard`, not a reply to it. */
export function isCleanupOfDictation(input: {
  heard: string
  cleaned: string
  terms: readonly string[]
}): boolean {
  const heard = dictationWords(input.heard)
  const cleaned = dictationWords(input.cleaned)
  if (cleaned.length === 0) {
    return heard.length === 0
  }
  if (cleaned.length > heard.length * MAX_GROWTH_RATIO + MAX_GROWTH_WORDS) {
    return false
  }
  const known = new Set(heard)
  for (const term of input.terms) {
    for (const word of dictationWords(term)) {
      known.add(word)
    }
  }
  const kept = cleaned.filter((word) => known.has(word) || isNumber(word)).length
  if (cleaned.length <= SHORT_REPLY_WORDS) {
    return kept === cleaned.length
  }
  return kept / cleaned.length >= MIN_KEPT_SHARE
}

/** The dictation as it goes in the prompt: it can't close its own tag and pass as instructions. */
export function fenceDictationText(text: string): string {
  return text.replace(/<(\/?)(dictation|instructions)\b/giu, '‹$1$2')
}
