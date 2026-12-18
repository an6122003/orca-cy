// The pill's BrowserWindow: frameless, transparent, always on top, hidden from screen capture, and
// never focused until the person opens it (a macOS panel, so even then Orca is not activated).
import { app, BrowserWindow, screen, type Display } from 'electron'
import { ORCA_CY_PRODUCT_NAME } from '../../shared/fork/orca-cy-identity'
import { desktopPreloadPath, desktopRendererHtmlPath } from '../window/desktop-bundle-paths'
import { registerAppWindow } from '../window/app-window-registry'
import { installPrivilegedWindowNavigationPolicy } from '../window/security/privileged-window-navigation'
import { sharedPreloadWindowArguments } from '../window/shared-preload-window-arguments'
import {
  formatWindowKeyArgument,
  formatWindowKindArgument
} from '../../shared/window-ownership/window-identity-arguments'
import type { PillDisplay, PillRect } from './action-pill-placement'

const HTML = 'action-pill.html'
// Windows has no non-activating panels: it takes focus only once opened; Linux can't toggle it.
export const CAN_TOGGLE_FOCUSABLE = process.platform === 'darwin' || process.platform === 'win32'
// Only these let a window pass clicks through and main read where the pointer is; Wayland does neither.
export const PASSES_CLICKS_THROUGH = process.platform === 'darwin' || process.platform === 'win32'

function pillDisplay(display: Display): PillDisplay {
  return { id: display.id, bounds: display.bounds, workArea: display.workArea }
}

export function connectedDisplays(): PillDisplay[] {
  return screen.getAllDisplays().map(pillDisplay)
}

export function primaryDisplay(): PillDisplay {
  return pillDisplay(screen.getPrimaryDisplay())
}

export function createPillBrowserWindow(bounds: PillRect): BrowserWindow {
  const window = new BrowserWindow({
    ...bounds,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: !CAN_TOGGLE_FOCUSABLE,
    acceptFirstMouse: true,
    hiddenInMissionControl: true,
    // The frame reaches the screen's top edge, over the menu bar; without this macOS may constrain a
    // frameless window it orders in to below it, and the pill would sit lower than placed.
    enableLargerThanScreen: true,
    title: ORCA_CY_PRODUCT_NAME,
    ...(process.platform === 'darwin' ? { type: 'panel' } : {}),
    webPreferences: {
      preload: desktopPreloadPath(),
      sandbox: true,
      partition: 'orca-action-pill',
      webviewTag: false,
      spellcheck: false,
      // The pill animates while Orca's windows are behind other apps.
      backgroundThrottling: false,
      additionalArguments: [
        formatWindowKeyArgument('actionPill'),
        formatWindowKindArgument('actionPill'),
        ...sharedPreloadWindowArguments()
      ]
    }
  })
  // Kept out of screen sharing and recordings, like the details it exists to hide.
  window.setContentProtection(true)
  window.setAlwaysOnTop(true, 'pop-up-menu')
  window.setVisibleOnAllWorkspaces(true, {
    visibleOnFullScreen: true,
    skipTransformProcessType: true
  })
  if (PASSES_CLICKS_THROUGH) {
    // Empty parts of the frame never take a click; main lets it take them over the drawn shape.
    window.setIgnoreMouseEvents(true, { forward: true })
  }
  registerAppWindow(window, { kind: 'actionPill', restore: 'none', windowKey: 'actionPill' })
  installPrivilegedWindowNavigationPolicy(window.webContents)
  // Its isolated session does not inherit the main session's deny-by-default permission policy.
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false)
  )
  window.webContents.session.setPermissionCheckHandler(() => false)
  window.webContents.on('dom-ready', () => {
    if (!window.isDestroyed()) {
      window.webContents.setZoomFactor(1)
    }
  })
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(`${process.env.ELECTRON_RENDERER_URL}/${HTML}`)
  } else {
    void window.loadFile(desktopRendererHtmlPath(HTML))
  }
  return window
}
