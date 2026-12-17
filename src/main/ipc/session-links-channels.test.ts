import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

// Session-link handlers load on first use, so every channel they handle must be in the lazy list.
it('lists every session-link handler for lazy registration', () => {
  const read = (path: string): string => readFileSync(join(__dirname, path), 'utf8')
  const handled = [...read('session-links.ts').matchAll(/ipc\.handle\(\s*'([^']+)'/g)].map(
    (match) => match[1]
  )
  const listed = [
    ...read('register-core-handlers/lazy-rare-ipc-handlers.ts').matchAll(/'(sessionLinks:[^']+)'/g)
  ].map((match) => match[1])
  expect(handled.length).toBeGreaterThan(0)
  expect([...listed].sort()).toEqual([...handled].sort())
})
