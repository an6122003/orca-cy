import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ shell: { openExternal: vi.fn() } }))

import { codexThreadUrl } from './open-session-in-app'

describe('codexThreadUrl', () => {
  it('links a thread id to the Codex app', () => {
    expect(codexThreadUrl('019a2b3c-4d5e-7f60-8a9b-0c1d2e3f4a5b')).toBe(
      'codex://threads/019a2b3c-4d5e-7f60-8a9b-0c1d2e3f4a5b'
    )
  })

  it('refuses ids that could change the link', () => {
    expect(codexThreadUrl('abc/../../x')).toBeNull()
    expect(codexThreadUrl('short')).toBeNull()
    expect(codexThreadUrl('019a2b3c?evil=1')).toBeNull()
  })
})
