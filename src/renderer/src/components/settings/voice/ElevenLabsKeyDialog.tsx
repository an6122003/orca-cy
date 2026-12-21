import { ExternalLink, Loader2, Lock } from 'lucide-react'
import { Button } from '../../ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../../ui/dialog'
import { Input } from '../../ui/input'
import { Label } from '../../ui/label'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'

const ELEVENLABS_API_KEYS_URL = 'https://elevenlabs.io/app/settings/api-keys'

type ElevenLabsKeyDialogProps = {
  open: boolean
  configured: boolean
  apiKeyDraft: string
  pending: boolean
  onOpenChange: (open: boolean) => void
  onApiKeyDraftChange: (value: string) => void
  onSave: () => void
  onClear: () => void
}

export function ElevenLabsKeyDialog({
  open,
  configured,
  apiKeyDraft,
  pending,
  onOpenChange,
  onApiKeyDraftChange,
  onSave,
  onClear
}: ElevenLabsKeyDialogProps): React.JSX.Element {
  const t = useTranslate()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t('components.settings.voice.elevenLabs.title', 'ElevenLabs transcription')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'components.settings.voice.elevenLabs.description',
              'Audio is sent to ElevenLabs only when ElevenLabs Scribe is selected. The key needs the Speech to Text permission.'
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="elevenlabs-speech-api-key">
              {t('components.settings.voice.elevenLabs.apiKey', 'API key')}
            </Label>
            <Button
              variant="link"
              size="inlineText"
              onClick={(event) =>
                openAppHttpLink(ELEVENLABS_API_KEYS_URL, { event, destination: 'system' })
              }
            >
              {t('components.settings.voice.elevenLabs.getKey', 'Get API key')}
              <ExternalLink />
            </Button>
          </div>
          <Input
            id="elevenlabs-speech-api-key"
            type="password"
            value={apiKeyDraft}
            placeholder={
              configured
                ? t('components.settings.voice.elevenLabs.keyConfigured', 'API key configured')
                : t('components.settings.voice.elevenLabs.keyPlaceholder', 'sk_...')
            }
            disabled={pending}
            onChange={(event) => onApiKeyDraftChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && apiKeyDraft.trim()) {
                onSave()
              }
            }}
          />
        </div>
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground/70">
          <Lock className="size-3 shrink-0" />
          {t(
            'auto.components.settings.OpenAiTranscriptionKeyDialog.d246b2bdb3',
            'Local runtime keys are stored in ~/.orca using Electron encrypted storage when available.'
          )}
        </p>
        <DialogFooter>
          {configured && (
            <Button variant="outline" disabled={pending} onClick={onClear}>
              {t('auto.components.settings.OpenAiTranscriptionKeyDialog.be6c3f2eba', 'Clear key')}
            </Button>
          )}
          <Button disabled={pending || !apiKeyDraft.trim()} onClick={onSave}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            {t('auto.components.settings.OpenAiTranscriptionKeyDialog.bce1b6d18a', 'Save key')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
