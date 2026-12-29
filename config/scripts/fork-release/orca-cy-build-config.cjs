// Packaging values for Orca Cy, the fork. Its identity lives in src/shared/fork/orca-cy-identity.json.
const orcaCyIdentity = require('../../../src/shared/fork/orca-cy-identity.json')

const ORCA_CY_RELEASE_VERSION_ENV = 'ORCA_CY_RELEASE_VERSION'

// Release artifacts: no spaces, and the endings the updater's installer patterns look for.
const ORCA_CY_ARTIFACT_NAMES = {
  mac: 'Orca-Cy-${version}-macos-${arch}.${ext}',
  windows: 'Orca-Cy-${version}-windows-setup.${ext}',
  appImage: 'Orca-Cy-${version}-linux.${ext}',
  linuxPackage: 'Orca-Cy-${version}-linux-${arch}.${ext}'
}

// What `ORCA_CY_ARTIFACT_NAMES.appImage` expands to; the fork's workflow builds Linux for x64 only.
const ORCA_CY_APPIMAGE_NAME = /^Orca-Cy-\d+\.\d+\.\d+-cy\.\d+-linux\.AppImage$/

/** The release's `<package.json version>-cy.<N>` (a leading `v` is allowed), or undefined when unset. */
function resolveOrcaCyReleaseVersion(env, packageVersion) {
  const raw = env[ORCA_CY_RELEASE_VERSION_ENV]?.trim()
  if (!raw) {
    return undefined
  }
  const version = raw.replace(/^v/i, '')
  const match = /^(\d+\.\d+\.\d+)-cy\.(?:0|[1-9]\d*)$/.exec(version)
  if (!match || match[1] !== packageVersion) {
    throw new Error(
      `${ORCA_CY_RELEASE_VERSION_ENV} must be ${packageVersion}-cy.<N> (package.json version), got "${raw}"`
    )
  }
  return version
}

/** Linux packages keep productName "Orca" so they still install to /opt/Orca. */
function isLinuxElectronBuilderTarget({ platform = process.platform, argv = process.argv } = {}) {
  if (argv.some((arg) => arg === '--linux' || arg === '-l')) {
    return true
  }
  const otherTarget = ['--mac', '-m', '--macos', '--win', '-w', '--windows']
  return platform === 'linux' && !argv.some((arg) => otherTarget.includes(arg))
}

module.exports = {
  ORCA_CY_APPIMAGE_NAME,
  ORCA_CY_ARTIFACT_NAMES,
  ORCA_CY_RELEASE_VERSION_ENV,
  isLinuxElectronBuilderTarget,
  orcaCyIdentity,
  resolveOrcaCyReleaseVersion
}
