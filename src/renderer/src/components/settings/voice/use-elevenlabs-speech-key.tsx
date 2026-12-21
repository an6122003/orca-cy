import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import { toast } from 'sonner'
import type {
  SpeechModelManifest,
  SpeechModelState,
  VoiceSettings
} from '../../../../../shared/speech/speech-types'
import type { SecretAtRestProtection } from '../../../../../shared/secure-storage/secret-at-rest-protection'
import { UnsealedCredentialNotice } from '../../provider-accounts/UnsealedCredentialNotice'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorMessage } from '@/runtime/errors/ipc-error'
import { ElevenLabsKeyDialog } from './ElevenLabsKeyDialog'
import { OpenAiTranscriptionSettingsRow } from './OpenAiTranscriptionSettingsRow'

type ElevenLabsSpeechKeyInput = {
  catalog: SpeechModelManifest[]
  modelStates: SpeechModelState[]
  selectedModel: SpeechModelManifest | undefined
  currentModelId: string
  mountedRef: RefObject<boolean>
  updateVoiceSettings: (updates: Partial<VoiceSettings>) => void
  refreshModelStates: () => Promise<void> | void
}

export type ElevenLabsSpeechKey = {
  /** Opens the key dialog; a model id is selected once its key saves. */
  openSetup: (modelId: string | null) => void
  row: ReactNode
  dialog: ReactNode
}

// Module level: the React Compiler can't compile try/finally inside a hook.
async function whilePending(
  setPending: (pending: boolean) => void,
  mountedRef: RefObject<boolean>,
  work: () => Promise<void>
): Promise<void> {
  setPending(true)
  try {
    await work()
  } finally {
    if (mountedRef.current) {
      setPending(false)
    }
  }
}

/** The ElevenLabs key row and dialog; like OpenAI's, the key is verified in main before it is saved. */
export function useElevenLabsSpeechKey({
  catalog,
  modelStates,
  selectedModel,
  currentModelId,
  mountedRef,
  updateVoiceSettings,
  refreshModelStates
}: ElevenLabsSpeechKeyInput): ElevenLabsSpeechKey {
  const t = useTranslate()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  const [pendingModelId, setPendingModelId] = useState<string | null>(null)
  const [protection, setProtection] = useState<SecretAtRestProtection | null>(null)

  const model = catalog.find((m) => m.provider === 'elevenlabs')
  // Main reports the model ready once a key file exists; no keychain read is needed to know that.
  const configured =
    model !== undefined && modelStates.some((s) => s.id === model.id && s.status === 'ready')

  useEffect(() => {
    let cancelled = false
    void window.api.speech
      .getElevenLabsApiKeyStatus()
      .then((status) => {
        if (!cancelled) {
          setProtection(status.protection)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [configured])

  const finish = async (): Promise<void> => {
    await refreshModelStates()
    setDialogOpen(false)
    setDraft('')
    setPendingModelId(null)
  }

  const save = (key: string): Promise<void> =>
    whilePending(setPending, mountedRef, async () => {
      try {
        const status = await window.api.speech.saveElevenLabsApiKey(key)
        setProtection(status.protection)
        updateVoiceSettings({ sttModel: pendingModelId ?? currentModelId })
        await finish()
        toast.success(t('components.settings.voice.elevenLabs.saved', 'ElevenLabs API key saved'))
      } catch (err) {
        toast.error(
          readIpcErrorMessage(err) ??
            t(
              'components.settings.voice.elevenLabs.saveFailed',
              'Failed to save ElevenLabs API key'
            )
        )
      }
    })

  const clear = (): Promise<void> =>
    whilePending(setPending, mountedRef, async () => {
      try {
        await window.api.speech.clearElevenLabsApiKey()
        setProtection(null)
        if (selectedModel?.provider === 'elevenlabs') {
          updateVoiceSettings({ sttModel: '' })
        }
        await finish()
        toast.success(
          t('components.settings.voice.elevenLabs.cleared', 'ElevenLabs API key cleared')
        )
      } catch (err) {
        toast.error(
          readIpcErrorMessage(err) ??
            t(
              'components.settings.voice.elevenLabs.clearFailed',
              'Failed to clear ElevenLabs API key'
            )
        )
      }
    })

  const openSetup = (modelId: string | null): void => {
    setPendingModelId(modelId)
    setDraft('')
    setDialogOpen(true)
  }

  const row = configured ? (
    <>
      <div data-settings-row="" className="py-3 empty:hidden">
        <UnsealedCredentialNotice
          protection={protection}
          credentialName={t(
            'components.settings.voice.elevenLabs.keyName',
            'Your ElevenLabs transcription key'
          )}
        />
      </div>
      <OpenAiTranscriptionSettingsRow
        variant="elevenlabs"
        configured
        disabled={pending}
        onConfigure={() => openSetup(null)}
        onClear={() => void clear()}
      />
    </>
  ) : null

  const dialog = (
    <ElevenLabsKeyDialog
      open={dialogOpen}
      configured={configured}
      apiKeyDraft={draft}
      pending={pending}
      onOpenChange={setDialogOpen}
      onApiKeyDraftChange={setDraft}
      onSave={(key) => void save(key)}
      onClear={() => void clear()}
    />
  )

  return { openSetup, row, dialog }
}
