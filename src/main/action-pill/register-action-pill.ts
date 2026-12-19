// Starts the private action pill when its setting turns on and stops it when it turns off; nothing
// of it loads while the setting is off.
import type { Store } from '../persistence/loading-store/store'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import { registerLazyIpcHandleGroup } from '../ipc/lazy-ipc-handle-group'
import { getProfileUserDataPath } from '../orca-profiles/profile-storage-paths'
import { getHostDisplayLabelOverrides } from '../../shared/execution-host/host-setting-overrides'
import type { ActionPillController } from './action-pill-controller'

const ACTION_PILL_IPC_CHANNELS: readonly string[] = [
  'actionPill:getState',
  'actionPill:expand',
  'actionPill:collapse',
  'actionPill:list',
  'actionPill:detail',
  'actionPill:answer',
  'actionPill:dismiss',
  'actionPill:open',
  'actionPill:dragStart',
  'actionPill:dragMove',
  'actionPill:dragEnd',
  'actionPill:setShape'
]

async function startActionPill(
  store: Store,
  runtime: OrcaRuntimeService
): Promise<ActionPillController> {
  const [
    { ActionPillController },
    { ActionPillWindow },
    { actionPillPositionFile },
    { actionPillRpc },
    { ActionPillDismissals, actionPillDismissalFile },
    registry,
    environments
  ] = await Promise.all([
    import('./action-pill-controller'),
    import('./action-pill-window'),
    import('./action-pill-position-store'),
    import('./action-pill-rpc'),
    import('./action-pill-dismissals'),
    import('../native-chat/agent-session-wire/host/structured-agent-session-registry'),
    import('../../shared/remote-runtime/host-store/runtime-environment-store')
  ])
  const userDataPath = getProfileUserDataPath()
  const window = new ActionPillWindow(actionPillPositionFile(userDataPath))
  const controller = new ActionPillController(runtime, window, {
    chat: () => registry.getStructuredAgentSessionHost(),
    rpc: actionPillRpc(runtime),
    hostNames: async () => ({
      sshTargets: store.getSshTargets(),
      environments: await environments.listEnvironments(userDataPath),
      overrides: getHostDisplayLabelOverrides(store.getSettings())
    }),
    dismissals: new ActionPillDismissals(actionPillDismissalFile(userDataPath))
  })
  controller.start()
  return controller
}

export function registerActionPill(store: Store, runtime: OrcaRuntimeService): void {
  let running: Promise<ActionPillController | null> | null = null

  const sync = (settings: GlobalSettings): void => {
    const on = settings.notifications?.privateActionPill === true
    if (on && !running) {
      running = startActionPill(store, runtime).catch((error: unknown) => {
        console.warn('[action-pill] could not start', error)
        running = null
        return null
      })
    } else if (!on && running) {
      const stopping = running
      running = null
      void stopping.then((controller) => controller?.stop())
    }
  }

  store.onSettingsChanged((updates, settings) => {
    if ('notifications' in updates) {
      sync(settings)
    }
  })
  sync(store.getSettings())

  registerLazyIpcHandleGroup(ACTION_PILL_IPC_CHANNELS, async (ipc) => {
    const { registerActionPillIpc } = await import('./action-pill-ipc')
    registerActionPillIpc(ipc, () => running ?? Promise.resolve(null))
  })
}
