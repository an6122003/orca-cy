import { ORCA_CY_MAC_APP_ID } from '../../shared/fork/orca-cy-identity'

const MACOS_PACKAGED_BUNDLE_ID = ORCA_CY_MAC_APP_ID

// Dev launches run a rebranded Electron.app whose bundle ID the launcher exports.
export function getMacosNotificationBundleId(): string {
  return process.env.ORCA_DEV_MACOS_BUNDLE_ID ?? MACOS_PACKAGED_BUNDLE_ID
}
