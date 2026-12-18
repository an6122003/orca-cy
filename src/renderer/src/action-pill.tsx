import './assets/renderer.css'

import { StrictMode, useEffect } from 'react'
import { ActionPillRoot } from './components/action-pill/ActionPillRoot'
import { applyStartupAppTheme, useAppThemePaint } from './app-shell/appearance/use-app-theme-paint'
import { buildAppFontFamily } from './app-shell/appearance/app-font-family'
import { getOrCreateRendererRoot } from './app-shell/startup/react-renderer-root'
import { I18nProvider } from './i18n/I18nProvider'
import { useReduceVisualEffects } from './hooks/theme/use-reduce-visual-effects'
import { useAppStore } from './store/index'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'

function applyPillFonts(settings: GlobalSettings | null): void {
  document.documentElement.style.setProperty(
    '--app-font-family',
    buildAppFontFamily(settings?.appFontFamily)
  )
}

// The window is transparent; only the pill and panel paint, never a theme background behind them.
document.documentElement.style.background = 'transparent'
document.body.style.background = 'transparent'

let startupSettings: GlobalSettings | null = null
try {
  startupSettings = window.api.settings.getSync()
} catch {
  // The async read below still fills the store.
}
if (startupSettings) {
  useAppStore.setState({ settings: startupSettings })
}
applyStartupAppTheme(startupSettings)
applyPillFonts(startupSettings)

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Action pill root element not found.')
}

function ActionPillSettingsSync(): null {
  const settings = useAppStoreKey('settings')
  useReduceVisualEffects(settings?.reduceVisualEffects)
  useAppThemePaint()

  useEffect(() => {
    let disposed = false
    const setSettings = (next: GlobalSettings): void => {
      if (!disposed) {
        useAppStore.setState({ settings: next })
      }
    }
    const offChanged = window.api.settings.onChanged((updates) => {
      const current = useAppStore.getState().settings
      if (current) {
        setSettings({ ...current, ...updates })
      }
    })
    void window.api.settings
      .get()
      .then(setSettings)
      .catch(() => undefined)
    return () => {
      disposed = true
      offChanged()
    }
  }, [])

  useEffect(() => {
    applyPillFonts(settings)
  }, [settings])

  return null
}

getOrCreateRendererRoot(rootElement, import.meta.hot?.data).render(
  <StrictMode>
    <I18nProvider>
      <ActionPillSettingsSync />
      <ActionPillRoot />
    </I18nProvider>
  </StrictMode>
)
