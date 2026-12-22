import { app } from 'electron'

// Orca Sessions ships as a local build ("1.4.x-local.<time>.<commit>"). Orca's releases would
// replace it with plain Orca, so it never looks for them; unpackaged dev runs don't either.
const LOCAL_BUILD_VERSION = /-local\./

/** Whether this build checks for, offers and installs Orca's releases. */
export function takesOrcaReleases(): boolean {
  return app.isPackaged && !LOCAL_BUILD_VERSION.test(app.getVersion())
}
