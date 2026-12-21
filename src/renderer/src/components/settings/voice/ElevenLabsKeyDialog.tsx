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
import { useElevenLabsKeyPickup } from './use-elevenlabs-key-pickup'

const ELEVENLABS_API_KEYS_URL = 'https://elevenlabs.io/app/settings/api-keys'

type ElevenLabsKeyDialogProps = {
  open: boolean
  configured: boolean
  apiKeyDraft: string
  pending: boolean
  onOpenChange: (open: boolean) => void
  onApiKeyDraftChange: (value: string) => void
  /** Verifies and saves this key. */
  onSave: (key: string) => void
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
  const pickup = useElevenLabsKeyPickup(open && !pending, (key) => {
    onApiKeyDraftChange(key)
    onSave(key)
  })
  const save = (): void => {
    if (apiKeyDraft.trim()) {
      onSave(apiKeyDraft)
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        pickup.cancel()
        onOpenChange(next)
      }}
    >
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
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>
            <Button
              variant="link"
              size="inline"
              disabled={pending}
              onClick={(event) => {
                pickup.awaitCopy()
                openAppHttpLink(ELEVENLABS_API_KEYS_URL, { event, destination: 'system' })
              }}
            >
              {t('components.settings.voice.elevenLabs.openKeys', 'Open ElevenLabs')}
              <ExternalLink />
            </Button>
          </li>
          <li>
            {t(
              'components.settings.voice.elevenLabs.createKey',
              'Create an API key with Speech to Text turned on'
            )}
          </li>
          <li>
            {t(
              'components.settings.voice.elevenLabs.copyKey',
              'Copy it and come back here. Orca picks it up and checks it.'
            )}
          </li>
        </ol>
        {pickup.waiting ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="size-3 animate-spin" />
            {t(
              'components.settings.voice.elevenLabs.waitingForCopy',
              'Waiting for you to copy the key…'
            )}
          </p>
        ) : null}
        {pickup.missed ? (
          <p className="text-xs text-muted-foreground">
            {t(
              'components.settings.voice.elevenLabs.noKeyCopied',
              'No ElevenLabs key was copied. Copy it again, or paste it below.'
            )}
          </p>
        ) : null}
        <div className="space-y-2">
          <Label htmlFor="elevenlabs-speech-api-key">
            {t('components.settings.voice.elevenLabs.apiKey', 'API key')}
          </Label>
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
            onChange={(event) => {
              pickup.cancel()
              onApiKeyDraftChange(event.target.value)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                save()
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
          <Button disabled={pending || !apiKeyDraft.trim()} onClick={save}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            {t('auto.components.settings.OpenAiTranscriptionKeyDialog.bce1b6d18a', 'Save key')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
