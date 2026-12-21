import { saveElevenLabsSpeechApiKey } from './elevenlabs-api-key-store'
import {
  ELEVENLABS_TRANSCRIPTION_MODEL,
  isElevenLabsPermissionError,
  postElevenLabsTranscription,
  readElevenLabsErrorMessage,
  type ElevenLabsTranscriptionResponse
} from './elevenlabs-transcription-client'

const KEY_CHECK_TIMEOUT_MS = 10_000

/**
 * Refuses keys ElevenLabs rejects for speech-to-text; offline or other failures still save, like OpenAI's check.
 * Posts a transcription with no audio: ElevenLabs checks the key and its Speech to Text permission before it
 * asks for a file, so nothing is transcribed or billed. GET /v1/user would also need the User permission.
 */
export async function saveVerifiedElevenLabsSpeechApiKey(apiKey: string): Promise<void> {
  const trimmed = apiKey.trim()
  if (trimmed) {
    await rejectUnauthorizedKey(trimmed)
  }
  await saveElevenLabsSpeechApiKey(apiKey)
}

async function rejectUnauthorizedKey(apiKey: string): Promise<void> {
  const form = new FormData()
  form.append('model_id', ELEVENLABS_TRANSCRIPTION_MODEL)
  let response: Response
  try {
    response = await postElevenLabsTranscription(
      apiKey,
      form,
      AbortSignal.timeout(KEY_CHECK_TIMEOUT_MS)
    )
  } catch {
    return
  }
  if (response.status !== 401 && response.status !== 403) {
    void response.body?.cancel().catch(() => undefined)
    return
  }
  const data: ElevenLabsTranscriptionResponse = await response.json().catch(() => ({}))
  if (isElevenLabsPermissionError(data)) {
    throw new Error(
      'This ElevenLabs API key lacks the Speech to Text permission. Allow it for the key and try again.'
    )
  }
  // 403 without a permission error is an IP allowlist or a disabled key.
  throw new Error(readElevenLabsErrorMessage(data, apiKey) ?? 'ElevenLabs rejected this API key.')
}
