// Bare expo-notifications defaults to sandbox entitlements while non-dev push-token.ts reports production, silently losing TestFlight/App Store pushes.
// Derive APNs mode from release workflow env; Expo still supplies app.json, including Fastlane version/buildNumber rewrites, for everything else.
const APS_ENVIRONMENT =
  process.env.ORCA_IOS_APS_ENVIRONMENT === 'production' ? 'production' : 'development'

// A personal TestFlight build (scripts/fork-ios-testflight.sh) ships under its own App Store
// record: its bundle id, team, home-screen name and build number come from these variables.
// Unset, the upstream values in app.json stand.
const forkIos = {
  ...(process.env.ORCA_IOS_BUNDLE_ID ? { bundleIdentifier: process.env.ORCA_IOS_BUNDLE_ID } : {}),
  ...(process.env.ORCA_IOS_APPLE_TEAM_ID
    ? { appleTeamId: process.env.ORCA_IOS_APPLE_TEAM_ID }
    : {}),
  ...(process.env.ORCA_IOS_BUILD_NUMBER ? { buildNumber: process.env.ORCA_IOS_BUILD_NUMBER } : {})
}
const forkDisplayName = process.env.ORCA_IOS_DISPLAY_NAME

module.exports = ({ config }) => ({
  ...config,
  // `expo run` installs a dev-client build cached for the current native fingerprint instead of
  // rebuilding; scripts/native-client.mjs populates the cache.
  buildCacheProvider: { plugin: './scripts/native-build-cache.cjs' },
  ios: {
    ...config.ios,
    ...forkIos,
    ...(forkDisplayName
      ? { infoPlist: { ...config.ios?.infoPlist, CFBundleDisplayName: forkDisplayName } }
      : {}),
    entitlements: { ...config.ios?.entitlements, 'aps-environment': APS_ENVIRONMENT }
  },
  plugins: (config.plugins ?? []).map((plugin) =>
    plugin === 'expo-notifications'
      ? [
          'expo-notifications',
          {
            enableBackgroundRemoteNotifications: true,
            mode: APS_ENVIRONMENT,
            icon: './assets/notification-icon.png'
          }
        ]
      : plugin
  )
})
