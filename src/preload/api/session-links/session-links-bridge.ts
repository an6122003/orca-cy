import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'
import {
  CLAUDE_REMOTE_PROGRESS_CHANNEL,
  type ClaudeRemoteSessionProgress
} from '../../../shared/claude-remote/claude-remote-session-types'
import {
  SESSIONS_VIEW_REPLY_CHANNEL,
  SESSIONS_VIEW_REQUEST_CHANNEL,
  type SessionsViewRequest
} from '../../../shared/sessions-view/sessions-view-types'

export const sessionLinksApi = {
  getClaudeDesktopIndex: () => ipcRenderer.invoke('sessionLinks:getClaudeDesktopIndex'),
  getClaudeDesktopProfileNames: () =>
    ipcRenderer.invoke('sessionLinks:getClaudeDesktopProfileNames'),
  openInClaudeDesktop: (args) => ipcRenderer.invoke('sessionLinks:openInClaudeDesktop', args),
  openInApp: (args) => ipcRenderer.invoke('sessionLinks:openInApp', args),
  listBotSessions: () => ipcRenderer.invoke('sessionLinks:listBotSessions'),
  listBotFolders: () => ipcRenderer.invoke('sessionLinks:listBotFolders'),
  archiveInClaudeDesktop: (args: { sessionId: string }) =>
    ipcRenderer.invoke('sessionLinks:archiveInClaudeDesktop', args),
  findClaudeTranscript: (args: { sessionId: string }) =>
    ipcRenderer.invoke('sessionLinks:findClaudeTranscript', args),
  listClaudeCloudSessions: (args: { profileId: string; trust?: boolean; fresh?: boolean }) =>
    ipcRenderer.invoke('sessionLinks:listClaudeCloudSessions', args),
  prepareRemoteClaudeSession: (args) =>
    ipcRenderer.invoke('sessionLinks:prepareRemoteClaudeSession', args),
  remoteClaudeSessionDetails: (args) =>
    ipcRenderer.invoke('sessionLinks:remoteClaudeSessionDetails', args),
  onRemoteClaudeProgress: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: ClaudeRemoteSessionProgress) =>
      callback(progress)
    ipcRenderer.on(CLAUDE_REMOTE_PROGRESS_CHANNEL, listener)
    return () => {
      ipcRenderer.removeListener(CLAUDE_REMOTE_PROGRESS_CHANNEL, listener)
    }
  },
  onSessionsViewRequest: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      data: { requestId: string; request: SessionsViewRequest }
    ) => callback(data)
    ipcRenderer.on(SESSIONS_VIEW_REQUEST_CHANNEL, listener)
    return () => {
      ipcRenderer.removeListener(SESSIONS_VIEW_REQUEST_CHANNEL, listener)
    }
  },
  replySessionsView: (reply) => {
    ipcRenderer.send(SESSIONS_VIEW_REPLY_CHANNEL, reply)
  },
  setBotSession: (args) => ipcRenderer.invoke('sessionLinks:setBotSession', args)
} satisfies PreloadApi['sessionLinks']
