import { defineFixture } from '../../../component-fixtures/component-fixture'
import { ConfirmationDialogProvider } from '@/components/dismiss/confirmation/confirmation-dialog'
import type { OrcaProfileAuthStatus } from '../../../../../shared/orca-profiles/orca-profiles'
import ArtifactsSourcePage from './ArtifactsSourcePage'
import { saveArtifactsSource, type ArtifactsSource } from './claude-artifacts-source'

const SIGNED_OUT: OrcaProfileAuthStatus = {
  activeProfileId: 'fixture',
  configured: true,
  state: 'local',
  persistence: 'encrypted'
}
const SIGNED_IN: OrcaProfileAuthStatus = {
  ...SIGNED_OUT,
  state: 'connected',
  cloud: {
    cloudProfileId: 'c1',
    userId: 'u1',
    email: 'alex@example.com',
    displayName: 'Alex Chen',
    linkedAt: 1
  }
}

// No webview outside Electron, so the Claude side settles on its failed state.
function source(
  value: ArtifactsSource,
  width: number,
  orcaProfileAuthStatus = SIGNED_IN
): ReturnType<typeof defineFixture> {
  return defineFixture({
    width,
    store: { orcaProfileAuthStatus },
    setup: () => saveArtifactsSource(value),
    render: () => (
      <div className="flex" style={{ height: 360 }}>
        <ConfirmationDialogProvider>
          <ArtifactsSourcePage />
        </ConfirmationDialogProvider>
      </div>
    )
  })
}

export const claude = source('claude', 960)
export const claudeNarrow = source('claude', 520)
export const orca = source('orca', 960)
/** Not signed in to Orca: Claude's artifacts, with no sign-in screen even when Orca's was last open. */
export const orcaSignedOut = source('orca', 960, SIGNED_OUT)
