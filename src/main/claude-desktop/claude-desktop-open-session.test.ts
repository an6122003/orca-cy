import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ shell: { openExternal: vi.fn() } }))

import { claudeDesktopSessionUrl, runningClaudeDesktopsFromPs } from './claude-desktop-open-session'

const PS = [
  '  719 /Applications/Claude.app/Contents/MacOS/Claude',
  ' 1074 /Applications/Claude.app/Contents/Frameworks/Claude Helper.app/Contents/MacOS/Claude Helper --type=gpu-process --user-data-dir=/Users/dev/Library/Application Support/Claude',
  '44448 /Applications/Claude.app/Contents/MacOS/Claude --user-data-dir=/Users/dev/Library/Application Support/Claude-Second',
  '44450 /Applications/Claude.app/Contents/MacOS/Claude --type=renderer --user-data-dir=/Users/dev/Library/Application Support/Claude-Second',
  '50001 /Users/dev/.local/bin/claude --output-format stream-json',
  '50002 /Applications/Orca.app/Contents/MacOS/Orca'
].join('\n')

describe('runningClaudeDesktopsFromPs', () => {
  it('finds one main process per Desktop profile, named by its data folder', () => {
    expect(runningClaudeDesktopsFromPs(PS)).toEqual([
      { pid: 719, profileId: 'Claude' },
      { pid: 44448, profileId: 'Claude-Second' }
    ])
  })

  it('reads a data folder followed by more flags', () => {
    expect(
      runningClaudeDesktopsFromPs(
        '12 /Users/dev/Applications/Claude.app/Contents/MacOS/Claude --user-data-dir=/tmp/Claude-Work/ --startup'
      )
    ).toEqual([{ pid: 12, profileId: 'Claude-Work' }])
  })
})

describe('claudeDesktopSessionUrl', () => {
  const CLI = '11111111-1111-4111-8111-111111111111'

  it("opens a profile's own record by its Desktop id, as Desktop's own links do", () => {
    expect(claudeDesktopSessionUrl(CLI, 'local_22222222-2222-4222-8222-222222222222')).toBe(
      'claude://claude.ai/epitaxy/local_22222222-2222-4222-8222-222222222222'
    )
  })

  it('opens a cloud session on its own page, in either spelling of its id', () => {
    expect(claudeDesktopSessionUrl('cse_01AbC')).toBe('claude://claude.ai/epitaxy/session_01AbC')
    expect(claudeDesktopSessionUrl('session_01AbC')).toBe(
      'claude://claude.ai/epitaxy/session_01AbC'
    )
    expect(() => claudeDesktopSessionUrl('cse_01/../evil')).toThrow('Not a Claude Code session id')
  })

  it('falls back to the resume link and refuses anything else', () => {
    expect(claudeDesktopSessionUrl(CLI, 'local_../../evil')).toBe(`claude://resume?session=${CLI}`)
    expect(() => claudeDesktopSessionUrl('not-a-session')).toThrow('Not a Claude Code session id')
  })
})
