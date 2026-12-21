import { getMainHttpClient } from '../network/http-client'
import { elevenLabsLanguageCode } from '../../shared/speech/models/elevenlabs-language'

// https://elevenlabs.io/docs/api-reference/speech-to-text/convert
export const ELEVENLABS_TRANSCRIPTION_URL = 'https://api.elevenlabs.io/v1/speech-to-text'
export const ELEVENLABS_TRANSCRIPTION_MODEL = 'scribe_v2'

type ElevenLabsErrorDetail = {
  message?: unknown
  msg?: unknown
  status?: unknown
  code?: unknown
}

export type ElevenLabsTranscriptionResponse = {
  text?: unknown
  detail?: unknown
}

export function sanitizeElevenLabsErrorMessage(message: string, apiKey = ''): string {
  const sanitized = (apiKey.length >= 8 ? message.split(apiKey).join('[redacted]') : message)
    .replace(/\bxi-api-key(["']?\s*[:=]\s*["']?)[^\s"',;]+/gi, 'xi-api-key$1[redacted]')
    .replace(/\bsk_[A-Za-z0-9_-]+/g, '[redacted]')
    .trim()
  return sanitized || 'Transcription request failed'
}

function errorDetails(data: ElevenLabsTranscriptionResponse): ElevenLabsErrorDetail[] {
  const detail = data.detail
  const entries = Array.isArray(detail) ? detail : [detail]
  return entries.filter(
    (entry): entry is ElevenLabsErrorDetail => typeof entry === 'object' && entry !== null
  )
}

/** ElevenLabs puts errors in `detail`: an object with `message`, a validation list with `msg`, or a string. */
export function readElevenLabsErrorMessage(
  data: ElevenLabsTranscriptionResponse,
  apiKey = ''
): string | undefined {
  if (typeof data.detail === 'string') {
    return sanitizeElevenLabsErrorMessage(data.detail, apiKey)
  }
  const messages = errorDetails(data)
    .map((entry) => entry.message ?? entry.msg)
    .filter((message): message is string => typeof message === 'string' && message !== '')
  return messages.length > 0
    ? sanitizeElevenLabsErrorMessage(messages.join('; '), apiKey)
    : undefined
}

/** True when ElevenLabs refused the key for lacking a permission rather than being invalid. */
export function isElevenLabsPermissionError(data: ElevenLabsTranscriptionResponse): boolean {
  return errorDetails(data).some(
    (entry) => entry.status === 'missing_permissions' || entry.code === 'insufficient_permissions'
  )
}

/** The one request both transcription and the key check send; the main HTTP client follows the app's proxy. */
export function postElevenLabsTranscription(
  apiKey: string,
  form: FormData,
  signal: AbortSignal
): Promise<Response> {
  return getMainHttpClient().fetch(ELEVENLABS_TRANSCRIPTION_URL, {
    method: 'POST',
    // Key auth only: keep the provider's cookies out of the shared desktop session.
    credentials: 'omit',
    signal,
    headers: { 'xi-api-key': apiKey },
    body: form
  })
}

export function elevenLabsTranscriptionForm(wav: Blob, language: string | undefined): FormData {
  const form = new FormData()
  form.append('model_id', ELEVENLABS_TRANSCRIPTION_MODEL)
  // No language_code lets Scribe detect the language, which also suits speech that mixes two.
  const languageCode = elevenLabsLanguageCode(language)
  if (languageCode) {
    form.append('language_code', languageCode)
  }
  // Dictation wants words only, not "(laughter)" tags.
  form.append('tag_audio_events', 'false')
  form.append('file', wav, 'dictation.wav')
  return form
}

export async function transcribeWithElevenLabs(
  apiKey: string,
  wav: Blob,
  language: string | undefined,
  signal: AbortSignal
): Promise<string> {
  const response = await postElevenLabsTranscription(
    apiKey,
    elevenLabsTranscriptionForm(wav, language),
    signal
  )
  const data: ElevenLabsTranscriptionResponse = await response.json().catch(() => ({}))
  const error = readElevenLabsErrorMessage(data, apiKey)
  if (!response.ok) {
    throw new Error(`ElevenLabs transcription failed: ${error ?? response.statusText}`)
  }
  if (typeof data.text === 'string') {
    return data.text.trim()
  }
  throw new Error(error ?? 'ElevenLabs transcription response did not include text')
}
