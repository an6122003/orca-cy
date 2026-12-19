// The pill window's channels; each answers only the pill's own window, like the dashboard pop-out's.
import type { IpcMainInvokeEvent } from 'electron'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import { senderIs } from '../window/app-window-registry'
import type {
  ActionPillAnswerResult,
  ActionPillDetail,
  ActionPillItem,
  ActionPillState
} from '../../shared/action-pill/action-pill-types'
import {
  isActionPillItemId,
  readActionPillAnswer,
  readActionPillDismiss,
  readActionPillShape
} from '../../shared/action-pill/action-pill-answer-wire'
import type { ActionPillController } from './action-pill-controller'

const HIDDEN: ActionPillState = { count: 0, expanded: false, layout: null }
const REFUSED: ActionPillAnswerResult = { ok: false }
// Bounds one drag step; a pill is never moved farther than any display is wide.
const MAX_DRAG_DELTA = 100_000

function isDragDelta(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_DRAG_DELTA
}

export function registerActionPillIpc(
  ipc: IpcHandleRegistrar,
  current: () => Promise<ActionPillController | null>
): void {
  const pill = async (event: IpcMainInvokeEvent): Promise<ActionPillController | null> =>
    senderIs(event.sender, 'actionPill') ? current() : null

  ipc.handle(
    'actionPill:getState',
    async (event): Promise<ActionPillState> => (await pill(event))?.state() ?? HIDDEN
  )
  ipc.handle('actionPill:expand', async (event): Promise<void> => {
    const controller = await pill(event)
    controller?.expand()
  })
  ipc.handle('actionPill:collapse', async (event): Promise<void> => {
    const controller = await pill(event)
    controller?.collapse()
  })
  ipc.handle('actionPill:list', async (event): Promise<ActionPillItem[]> => {
    const controller = await pill(event)
    return controller ? controller.list() : []
  })
  ipc.handle('actionPill:detail', async (event, id: unknown): Promise<ActionPillDetail | null> => {
    const controller = await pill(event)
    return controller && isActionPillItemId(id) ? await controller.detail(id) : null
  })
  ipc.handle('actionPill:answer', async (event, raw: unknown): Promise<ActionPillAnswerResult> => {
    const controller = await pill(event)
    const answer = readActionPillAnswer(raw)
    return controller && answer ? await controller.answer(answer) : REFUSED
  })
  ipc.handle('actionPill:dismiss', async (event, raw: unknown): Promise<ActionPillAnswerResult> => {
    const controller = await pill(event)
    const request = readActionPillDismiss(raw)
    return controller && request ? await controller.dismiss(request) : REFUSED
  })
  ipc.handle('actionPill:open', async (event, id: unknown): Promise<void> => {
    const controller = await pill(event)
    if (controller && isActionPillItemId(id)) {
      controller.open(id)
    }
  })
  ipc.handle('actionPill:dragStart', async (event): Promise<void> => {
    const controller = await pill(event)
    controller?.dragStart()
  })
  ipc.handle('actionPill:dragMove', async (event, dx: unknown, dy: unknown): Promise<void> => {
    const controller = await pill(event)
    if (controller && isDragDelta(dx) && isDragDelta(dy)) {
      controller.dragMove(dx, dy)
    }
  })
  ipc.handle('actionPill:dragEnd', async (event): Promise<void> => {
    const controller = await pill(event)
    controller?.dragEnd()
  })
  ipc.handle('actionPill:setShape', async (event, raw: unknown): Promise<void> => {
    const controller = await pill(event)
    // null: nothing is drawn, so nothing takes clicks.
    const shape = raw === null ? null : readActionPillShape(raw)
    if (controller && (raw === null || shape)) {
      controller.setShape(shape)
    }
  })
}
