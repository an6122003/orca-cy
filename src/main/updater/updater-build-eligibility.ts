import { app } from 'electron'

// A local build ("1.4.x-local.<time>.<commit>") never looks for Orca Cy's releases ("1.4.x-cy.<N>"),
// which would replace it; unpackaged dev runs don't either.
const LOCAL_BUILD_VERSION = /-local\./

/** Whether this build checks for, offers and installs Orca Cy's releases. */
export function takesOrcaReleases(): boolean {
  return app.isPackaged && !LOCAL_BUILD_VERSION.test(app.getVersion())
}
