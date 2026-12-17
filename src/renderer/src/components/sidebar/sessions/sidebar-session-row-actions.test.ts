import { describe, expect, it, vi } from 'vitest'
import { aiVaultSessionAt } from '../../../../../shared/ai-vault/session-display/ai-vault-session-test-fixture'
import type { AiVaultSession } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import type { AiVaultResumeInChatEligibility } from '../../right-sidebar/ai-vault/session-actions/ai-vault-session-resume-in-chat'
import {
  resolveSidebarSessionRowActions,
  type SidebarSessionActionSources
} from './sidebar-session-row-actions'

const t = (_key: string, fallback: string): string => fallback

function claudeSession(): AiVaultSession {
  return {
    ...aiVaultSessionAt('/home/dev/acme-app'),
    agent: 'claude',
    sessionId: '00000000-0000-4000-8000-000000000001',
    messageCount: 4,
    previewMessages: [{ role: 'user', text: 'Fix checkout', timestamp: null }]
  }
}

function sources(resumeInChat: AiVaultResumeInChatEligibility) {
  const calls = {
    onResume: vi.fn(),
    onResumeInNewChat: vi.fn(),
    onJumpToOriginalPane: vi.fn()
  }
  const value: SidebarSessionActionSources = {
    getOriginalPaneTarget: () => null,
    isStructuredSessionOpen: () => false,
    getWorktreeInfo: () => null,
    getSessionResumeState: () => ({
      blocked: false,
      worktreeId: 'wt-1',
      usesSessionWorktree: false
    }),
    getSessionResumeInChat: () => resumeInChat,
    onJumpToWorktree: vi.fn(),
    onContinueInNewSession: vi.fn(),
    onResumeInNewCli: vi.fn(),
    onCopyResume: vi.fn(),
    onCopyId: vi.fn(),
    onCopyPath: vi.fn(),
    onOpenLog: vi.fn(),
    onRevealLog: vi.fn(),
    onOpenCwd: vi.fn(),
    onRevealArtifacts: vi.fn(),
    onRequestDelete: vi.fn(),
    onArchiveInDesktop: vi.fn(),
    ...calls
  }
  return { value, calls }
}

describe('resolveSidebarSessionRowActions', () => {
  it('opens a session in a project folder as an Orca chat', () => {
    const { value, calls } = sources({ available: true, workspaceId: 'ws-1' })
    resolveSidebarSessionRowActions(claudeSession(), value, t).open?.()
    expect(calls.onResumeInNewChat).toHaveBeenCalledWith(expect.anything(), 'ws-1')
    expect(calls.onResume).not.toHaveBeenCalled()
  })

  it('resumes in a terminal when no project holds its folder', () => {
    const { value, calls } = sources({ available: false, reason: 'workspace' })
    resolveSidebarSessionRowActions(claudeSession(), value, t).open?.()
    expect(calls.onResume).toHaveBeenCalledWith(expect.anything(), 'wt-1')
    expect(calls.onResumeInNewChat).not.toHaveBeenCalled()
  })

  it('opens an Antigravity app conversation in Antigravity, never a new CLI chat', () => {
    const { value, calls } = sources({ available: false, reason: 'agent' })
    const openOriginal = vi.fn()
    const session: AiVaultSession = {
      ...claudeSession(),
      agent: 'antigravity',
      filePath:
        '/home/dev/.gemini/antigravity/brain/abc/.system_generated/logs/transcript_full.jsonl'
    }
    resolveSidebarSessionRowActions(session, value, t, openOriginal).open?.()
    expect(openOriginal).toHaveBeenCalled()
    expect(calls.onResume).not.toHaveBeenCalled()
  })
})
