import { expect, it } from 'vitest'
import {
  currentRemoteClaudeChats,
  forgetRemoteClaudeChat,
  rememberRemoteClaudeChat,
  remoteClaudeChat,
  remoteClaudeChatForRow,
  remoteClaudeDownloadForRow,
  type RemoteClaudeChats
} from './remote-claude-chats'

const state: RemoteClaudeChats = {
  chats: {
    'provider-1': {
      sessionId: 'chat-1',
      workspaceId: 'ws',
      profileId: 'Claude-Second',
      title: 'Campaign Hub deployment context'
    },
    'provider-2': { sessionId: 'chat-2', workspaceId: 'ws', profileId: null, title: null }
  },
  downloads: [{ profileId: 'Claude-Second', title: 'JobTest', messages: 40 }]
}

it('finds the chat a cloud row opened, by profile and title, cut or not', () => {
  expect(remoteClaudeChatForRow(state, 'Claude-Second', 'Campaign Hub deployment context')).toEqual(
    { providerSessionId: 'provider-1', chat: state.chats['provider-1'] }
  )
  expect(remoteClaudeChatForRow(state, 'Claude-Second', 'Campaign Hub dep…')?.chat.sessionId).toBe(
    'chat-1'
  )
  expect(remoteClaudeChatForRow(state, 'Claude', 'Campaign Hub deployment context')).toBe(null)
  expect(remoteClaudeChatForRow(state, 'Claude-Second', 'Other')).toBe(null)
})

it('finds a row’s download', () => {
  expect(remoteClaudeDownloadForRow(state, 'Claude-Second', 'JobTest')?.messages).toBe(40)
  expect(remoteClaudeDownloadForRow(state, 'Claude', 'JobTest')).toBe(null)
})

it('remembers chats', () => {
  rememberRemoteClaudeChat('p', { sessionId: 's', workspaceId: 'w', profileId: 'a', title: 't' })
  expect(remoteClaudeChat('p')?.sessionId).toBe('s')
})

it('keeps one chat per row: a new copy replaces the old, and a forgotten one goes', () => {
  rememberRemoteClaudeChat('old', { sessionId: 's1', workspaceId: 'w', profileId: 'b', title: 'x' })
  rememberRemoteClaudeChat('new', { sessionId: 's2', workspaceId: 'w', profileId: 'b', title: 'x' })
  expect(remoteClaudeChat('old')).toBe(null)
  expect(remoteClaudeChatForRow(currentRemoteClaudeChats(), 'b', 'x')?.providerSessionId).toBe(
    'new'
  )
  forgetRemoteClaudeChat('new')
  expect(remoteClaudeChatForRow(currentRemoteClaudeChats(), 'b', 'x')).toBe(null)
})
