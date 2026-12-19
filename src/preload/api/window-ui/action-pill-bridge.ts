import { ipcRenderer } from 'electron'
import { subscribeToIpc } from '../subscribe-to-ipc'
import {
  ACTION_PILL_STATE_CHANNEL,
  type ActionPillState
} from '../../../shared/action-pill/action-pill-types'
import type { ActionPillApi } from './action-pill-api'

export const actionPillApi: ActionPillApi = {
  getState: () => ipcRenderer.invoke('actionPill:getState'),
  onState: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: ActionPillState): void =>
      callback(state)
    return subscribeToIpc(ACTION_PILL_STATE_CHANNEL, listener)
  },
  expand: () => ipcRenderer.invoke('actionPill:expand'),
  collapse: () => ipcRenderer.invoke('actionPill:collapse'),
  list: () => ipcRenderer.invoke('actionPill:list'),
  detail: (id) => ipcRenderer.invoke('actionPill:detail', id),
  answer: (answer) => ipcRenderer.invoke('actionPill:answer', answer),
  dismiss: (request) => ipcRenderer.invoke('actionPill:dismiss', request),
  open: (id) => ipcRenderer.invoke('actionPill:open', id),
  dragStart: () => ipcRenderer.invoke('actionPill:dragStart'),
  dragMove: (dx, dy) => ipcRenderer.invoke('actionPill:dragMove', dx, dy),
  dragEnd: () => ipcRenderer.invoke('actionPill:dragEnd'),
  setShape: (shape) => ipcRenderer.invoke('actionPill:setShape', shape)
}
