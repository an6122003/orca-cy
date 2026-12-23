// A bare code (`runtime_unavailable`) means nothing to a reader: say the fallback instead.
const BARE_CODE = /^[a-z][a-z0-9_]*$/

export function sessionsViewFailureText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message && !BARE_CODE.test(error.message)
    ? error.message
    : fallback
}
