import { describe, expect, it } from 'vitest'
import { aiVaultSessionAt } from '../../../../../shared/ai-vault/session-display/ai-vault-session-test-fixture'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { AiVaultResumeInChatEligibility } from '../../right-sidebar/ai-vault/session-actions/ai-vault-session-resume-in-chat'
import {
  canPrepareSessionResume,
  gitMarkerPaths,
  isFilesystemRoot,
  projectHoldingFolder,
  projectKindFor
} from './sessions-view-prepare-resume-rules'

const NO_WORKSPACE: AiVaultResumeInChatEligibility = { available: false, reason: 'workspace' }

function session(cwd: string | null, extra: Partial<AiVaultSession> = {}): AiVaultSession {
  return { ...aiVaultSessionAt(cwd ?? '/w/none'), cwd, ...extra }
}

describe('isFilesystemRoot', () => {
  it('knows a disk or share root on either platform', () => {
    for (const root of ['/', 'C:\\', 'c:/', 'D:', '\\\\server\\share', '//server/share/']) {
      expect(isFilesystemRoot(root)).toBe(true)
    }
    for (const folder of ['/w/app', 'C:\\work\\app', '\\\\server\\share\\app']) {
      expect(isFilesystemRoot(folder)).toBe(false)
    }
  })
})

describe('canPrepareSessionResume', () => {
  it('offers a local session blocked only by its folder being no project', () => {
    expect(canPrepareSessionResume(session('/w/app'), NO_WORKSPACE)).toBe(true)
    expect(canPrepareSessionResume(session('C:\\work\\app'), NO_WORKSPACE)).toBe(true)
  })

  it('leaves out sessions a project cannot help', () => {
    const available: AiVaultResumeInChatEligibility = { available: true, workspaceId: 'ws' }
    expect(canPrepareSessionResume(session('/w/app'), available)).toBe(false)
    expect(canPrepareSessionResume(session('/w/app'), { available: false, reason: 'agent' })).toBe(
      false
    )
    expect(canPrepareSessionResume(session('/w/app'), null)).toBe(false)
    expect(canPrepareSessionResume(session(null), NO_WORKSPACE)).toBe(false)
    expect(canPrepareSessionResume(session('/'), NO_WORKSPACE)).toBe(false)
    expect(canPrepareSessionResume(session('relative/app'), NO_WORKSPACE)).toBe(false)
    expect(canPrepareSessionResume(session('/w/.orca/bots/helper'), NO_WORKSPACE)).toBe(false)
    expect(
      canPrepareSessionResume(session('/w/app', { executionHostId: 'ssh:box' }), NO_WORKSPACE)
    ).toBe(false)
  })

  it('offers a Claude Desktop row whatever folder its record has', () => {
    const desktopOnly = session(null, { id: 'claude-desktop-only:abc', agent: 'claude' })
    expect(canPrepareSessionResume(desktopOnly, null)).toBe(true)
  })
})

describe('projectHoldingFolder', () => {
  const repos = [
    { id: 'outer', path: '/w', connectionId: null, executionHostId: null },
    { id: 'app', path: '/w/app', connectionId: null, executionHostId: null },
    { id: 'remote', path: '/w/app/sub', connectionId: 'box', executionHostId: null },
    { id: 'win', path: 'C:\\Work\\App', connectionId: null, executionHostId: null }
  ]

  it('reuses the deepest local project that holds the folder', () => {
    expect(projectHoldingFolder(repos, '/w/app/sub/deeper')?.id).toBe('app')
    expect(projectHoldingFolder(repos, '/w/other')?.id).toBe('outer')
    expect(projectHoldingFolder(repos, 'c:/work/app/src')?.id).toBe('win')
    expect(projectHoldingFolder(repos, '/x/app')).toBeNull()
  })
})

describe('gitMarkerPaths', () => {
  it('looks for .git in the folder and each parent short of the home folder', () => {
    expect(gitMarkerPaths('/Users/user/code/app')).toEqual([
      '/Users/user/code/app/.git',
      '/Users/user/code/.git'
    ])
    expect(gitMarkerPaths('C:\\Users\\user\\code\\app')).toEqual([
      'C:/Users/user/code/app/.git',
      'C:/Users/user/code/.git'
    ])
    expect(gitMarkerPaths('/srv/app')).toEqual(['/srv/app/.git', '/srv/.git'])
    expect(gitMarkerPaths('/Users/user')).toEqual([])
  })
})

describe('projectKindFor', () => {
  it('adds a Git project when a .git holds the folder, the home folder always as a folder', () => {
    expect(projectKindFor('/w/app', [false, true])).toBe('git')
    expect(projectKindFor('/w/app', [false, false])).toBe('folder')
    expect(projectKindFor('/Users/user', [true])).toBe('folder')
  })
})
