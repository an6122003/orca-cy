// The pill's own window: frameless, transparent, always on top, hidden from screen capture, and
// never focused until the person opens it (a macOS panel, so even then Orca is not activated).
import { app, BrowserWindow, screen, type Display } from 'electron'
import { desktopPreloadPath, desktopRendererHtmlPath } from '../window/desktop-bundle-paths'
import { registerAppWindow } from '../window/app-window-registry'
import { installPrivilegedWindowNavigationPolicy } from '../window/security/privileged-window-navigation'
import { sharedPreloadWindowArguments } from '../window/shared-preload-window-arguments'
import { isWindowlessLaunch } from '../window/activation/foreground-activation-policy'
import {
  formatWindowKeyArgument,
  formatWindowKindArgument
} from '../../shared/window-ownership/window-identity-arguments'
import {
  ACTION_PILL_STATE_CHANNEL,
  type ActionPillState
} from '../../shared/action-pill/action-pill-types'
import {
  NO_SAVED_PILL_POSITIONS,
  PILL_SIZE,
  displayNearest,
  panelBounds,
  resolvePillPosition,
  settlePillDrop,
  type PillDisplay,
  type PillPoint,
  type SavedPillPositions
} from './action-pill-placement'
import type { ActionPillPositionStore } from './action-pill-position-store'

const HTML = 'action-pill.html'
// Windows has no non-activating panels: it takes focus only once opened; Linux can't toggle it.
const CAN_TOGGLE_FOCUSABLE = process.platform === 'darwin' || process.platform === 'win32'

function pillDisplay(display: Display): PillDisplay {
  return { id: display.id, bounds: display.bounds, workArea: display.workArea }
}

function connectedDisplays(): PillDisplay[] {
  return screen.getAllDisplays().map(pillDisplay)
}

function createPillBrowserWindow(at: PillPoint): BrowserWindow {
  const window = new BrowserWindow({
    ...PILL_SIZE,
    ...at,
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
    title: 'Orca',
    ...(process.platform === 'darwin' ? { type: 'panel' } : {}),
    webPreferences: {
      preload: desktopPreloadPath(),
      sandbox: true,
      partition: 'orca-action-pill',
      webviewTag: false,
      spellcheck: false,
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

export class ActionPillWindow {
  private window: BrowserWindow | null = null
  private saved: SavedPillPositions = NO_SAVED_PILL_POSITIONS
  private pill: PillPoint | null = null
  private dragOrigin: PillPoint | null = null
  private expanded = false
  private state: ActionPillState = { count: 0, expanded: false }
  private readonly loaded: Promise<void>
  private readonly onDisplaysChanged = (): void => this.placeOnDisplays()

  constructor(private readonly positions: ActionPillPositionStore) {
    this.loaded = positions.read().then((saved) => {
      this.saved = saved
    })
    screen.on('display-removed', this.onDisplaysChanged)
    screen.on('display-metrics-changed', this.onDisplaysChanged)
  }

  isExpanded(): boolean {
    return this.expanded
  }

  async present(count: number): Promise<void> {
    await this.loaded
    this.state = { count, expanded: this.expanded }
    if (count === 0) {
      this.collapse()
      this.window?.hide()
      return
    }
    const window = this.ensureWindow()
    this.publish()
    if (!window.isVisible() && !isWindowlessLaunch()) {
      // Never show(): the pill must not take focus or raise Orca when something new waits.
      window.showInactive()
    }
  }

  expand(): void {
    const window = this.window
    if (!window || window.isDestroyed() || this.expanded || !this.pill) {
      return
    }
    const display = displayNearest(this.pill, connectedDisplays())
    if (!display) {
      return
    }
    this.expanded = true
    window.setBounds(panelBounds(this.pill, display))
    if (CAN_TOGGLE_FOCUSABLE) {
      window.setFocusable(true)
    }
    // The person clicked it: take keys for Escape and a typed reply.
    window.focus()
    this.publish()
  }

  collapse(): void {
    const window = this.window
    if (!window || window.isDestroyed() || !this.expanded) {
      return
    }
    this.expanded = false
    if (CAN_TOGGLE_FOCUSABLE) {
      window.setFocusable(false)
    }
    if (this.pill) {
      window.setBounds({ ...this.pill, ...PILL_SIZE })
    }
    this.publish()
  }

  dragStart(): void {
    this.dragOrigin = this.expanded ? null : this.pill
  }

  dragMove(dx: number, dy: number): void {
    const origin = this.dragOrigin
    if (origin && this.window && !this.window.isDestroyed()) {
      this.window.setPosition(Math.round(origin.x + dx), Math.round(origin.y + dy))
    }
  }

  dragEnd(): void {
    const window = this.window
    if (!this.dragOrigin || !window || window.isDestroyed()) {
      return
    }
    this.dragOrigin = null
    const [x = 0, y = 0] = window.getPosition()
    const settled = settlePillDrop(this.saved, { x, y }, connectedDisplays())
    this.saved = settled.saved
    this.pill = settled.point
    window.setPosition(settled.point.x, settled.point.y)
    void this.positions.write(settled.saved).catch((error: unknown) => {
      console.warn('[action-pill] could not save where the pill sits', error)
    })
  }

  dispose(): void {
    screen.off('display-removed', this.onDisplaysChanged)
    screen.off('display-metrics-changed', this.onDisplaysChanged)
    const window = this.window
    this.window = null
    if (window && !window.isDestroyed()) {
      window.destroy()
    }
  }

  currentState(): ActionPillState {
    return this.state
  }

  private publish(): void {
    this.state = { count: this.state.count, expanded: this.expanded }
    const contents = this.window?.webContents
    if (contents && !contents.isDestroyed()) {
      contents.send(ACTION_PILL_STATE_CHANNEL, this.state)
    }
  }

  private placeOnDisplays(): void {
    if (!this.window || this.window.isDestroyed()) {
      return
    }
    this.collapse()
    this.pill = resolvePillPosition(
      this.saved,
      connectedDisplays(),
      pillDisplay(screen.getPrimaryDisplay())
    )
    this.window.setBounds({ ...this.pill, ...PILL_SIZE })
  }

  private ensureWindow(): BrowserWindow {
    if (this.window && !this.window.isDestroyed()) {
      return this.window
    }
    this.pill = resolvePillPosition(
      this.saved,
      connectedDisplays(),
      pillDisplay(screen.getPrimaryDisplay())
    )
    const window = createPillBrowserWindow(this.pill)
    window.on('blur', () => {
      // A click outside closes it, like Escape.
      this.collapse()
    })
    window.on('closed', () => {
      if (this.window === window) {
        this.window = null
        this.expanded = false
      }
    })
    window.webContents.on('did-finish-load', () => this.publish())
    this.window = window
    return window
  }
}
