import { useState } from 'react'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import ArtifactsPage from '../ArtifactsPage'
import { ClaudeArtifactsPage } from './ClaudeArtifactsPage'
import { readArtifactsSource, saveArtifactsSource } from './claude-artifacts-source'

/** The Artifacts page: Orca's shared files, or claude.ai's artifacts, which only the desktop app can embed. */
export default function ArtifactsSourcePage(): React.JSX.Element {
  const t = useTranslate()
  const [source, setSource] = useState(readArtifactsSource)
  if (isWebClientLocation()) {
    return <ArtifactsPage />
  }
  const sourceSwitch = (
    <ToggleGroup
      type="single"
      variant="segmented-card"
      size="xs"
      className="w-36 shrink-0"
      aria-label={t('components.artifacts.source', 'Artifacts from')}
      value={source}
      onValueChange={(next) => {
        if (next === 'orca' || next === 'claude') {
          saveArtifactsSource(next)
          setSource(next)
        }
      }}
    >
      <ToggleGroupItem value="orca">{t('components.artifacts.sourceOrca', 'Orca')}</ToggleGroupItem>
      <ToggleGroupItem value="claude">
        {t('components.artifacts.sourceClaude', 'Claude')}
      </ToggleGroupItem>
    </ToggleGroup>
  )
  return source === 'claude' ? (
    <ClaudeArtifactsPage sourceSwitch={sourceSwitch} />
  ) : (
    <ArtifactsPage sourceSwitch={sourceSwitch} />
  )
}
