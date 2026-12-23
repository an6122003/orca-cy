import { defineFixture } from '../../../component-fixtures/component-fixture'
import { ConfirmationDialogProvider } from '@/components/dismiss/confirmation/confirmation-dialog'
import ArtifactsSourcePage from './ArtifactsSourcePage'
import { saveArtifactsSource, type ArtifactsSource } from './claude-artifacts-source'

// No webview outside Electron, so the Claude side settles on its failed state.
function source(value: ArtifactsSource, width: number): ReturnType<typeof defineFixture> {
  return defineFixture({
    width,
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
