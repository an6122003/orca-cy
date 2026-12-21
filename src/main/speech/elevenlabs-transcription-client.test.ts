import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OpenAiTranscriptionSession } from './openai-transcription-client'
import { sanitizeElevenLabsErrorMessage } from './elevenlabs-transcription-client'
import { saveVerifiedElevenLabsSpeechApiKey } from './elevenlabs-api-key-verification'
import { saveElevenLabsSpeechApiKey } from './elevenlabs-api-key-store'

vi.mock('./elevenlabs-api-key-store', () => ({ saveElevenLabsSpeechApiKey: vi.fn() }))

const FAKE_KEY = 'sk_fake0123456789abcdef'
const STT_URL = 'https://api.elevenlabs.io/v1/speech-to-text'

function stubFetch(status: number, body: unknown): RequestInit[] {
  const sent: RequestInit[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(url).toBe(STT_URL)
    sent.push(init)
    return new Response(JSON.stringify(body), { status })
  })
  return sent
}

function sentForm(init: RequestInit | undefined): FormData {
  if (!(init?.body instanceof FormData)) {
    throw new Error('Expected multipart body')
  }
  return init.body
}

async function transcribe(language: string | undefined): Promise<string> {
  const session = new OpenAiTranscriptionSession(
    () => ({ api: 'elevenlabs', url: STT_URL, model: 'scribe_v2', apiKey: FAKE_KEY, label: 'x' }),
    language
  )
  session.feedAudio(new Float32Array(160), 16000)
  return session.finish()
}

beforeEach(() => vi.mocked(saveElevenLabsSpeechApiKey).mockReset())
afterEach(() => vi.unstubAllGlobals())

describe('ElevenLabs transcription', () => {
  it('posts Scribe v2 with xi-api-key, the ISO-639-3 language and a WAV file', async () => {
    const sent = stubFetch(200, { text: ' xin chào, hello ', language_code: 'vie' })
    expect(await transcribe('vi')).toBe('xin chào, hello')
    expect(sent).toHaveLength(1)
    expect(sent[0].method).toBe('POST')
    expect(sent[0].credentials).toBe('omit')
    expect(sent[0].headers).toEqual({ 'xi-api-key': FAKE_KEY })
    const form = sentForm(sent[0])
    expect(form.get('model_id')).toBe('scribe_v2')
    expect(form.get('language_code')).toBe('vie')
    expect(form.get('tag_audio_events')).toBe('false')
    expect(form.has('model')).toBe(false)
    const file = form.get('file')
    if (!(file instanceof File)) {
      throw new Error('Expected WAV upload')
    }
    expect(file.name).toBe('dictation.wav')
    expect(file.type).toBe('audio/wav')
    expect(
      Buffer.from(await file.arrayBuffer())
        .subarray(0, 4)
        .toString()
    ).toBe('RIFF')
  })

  it('omits language_code for auto-detect and for codes Scribe does not list', async () => {
    for (const language of [undefined, 'auto', 'xx']) {
      const sent = stubFetch(200, { text: 'ok' })
      await transcribe(language)
      expect(sentForm(sent[0]).has('language_code')).toBe(false)
    }
  })

  it('reports ElevenLabs errors without the key', async () => {
    stubFetch(401, {
      detail: { status: 'invalid_api_key', message: `Invalid API key ${FAKE_KEY}` }
    })
    const error = await transcribe('en').catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(Error)
    expect(String(error)).toContain('ElevenLabs transcription failed: Invalid API key [redacted]')
    expect(String(error)).not.toContain(FAKE_KEY)
  })

  it('redacts xi-api-key headers and sk_ keys in any message', () => {
    expect(
      sanitizeElevenLabsErrorMessage('sent xi-api-key: abc.def-123 and sk_other999 to the server')
    ).toBe('sent xi-api-key: [redacted] and [redacted] to the server')
  })
})

describe('ElevenLabs key verification', () => {
  it('checks the key with a no-audio Scribe request and saves it when only the file is missing', async () => {
    const sent = stubFetch(422, { detail: [{ loc: ['body', 'file'], msg: 'Field required' }] })
    await saveVerifiedElevenLabsSpeechApiKey(` ${FAKE_KEY} `)
    expect(sent[0].headers).toEqual({ 'xi-api-key': FAKE_KEY })
    const form = sentForm(sent[0])
    expect(form.get('model_id')).toBe('scribe_v2')
    expect(form.has('file')).toBe(false)
    expect(saveElevenLabsSpeechApiKey).toHaveBeenCalledWith(` ${FAKE_KEY} `)
  })

  it('refuses an invalid key without echoing it', async () => {
    stubFetch(401, { detail: { status: 'invalid_api_key', message: `Bad key ${FAKE_KEY}` } })
    const error = await saveVerifiedElevenLabsSpeechApiKey(FAKE_KEY).catch((e: unknown) => e)
    expect(String(error)).toContain('Bad key [redacted]')
    expect(saveElevenLabsSpeechApiKey).not.toHaveBeenCalled()
  })

  it('names the missing Speech to Text permission', async () => {
    stubFetch(401, { detail: { status: 'missing_permissions', message: 'no speech_to_text' } })
    await expect(saveVerifiedElevenLabsSpeechApiKey(FAKE_KEY)).rejects.toThrow(
      'lacks the Speech to Text permission'
    )
    expect(saveElevenLabsSpeechApiKey).not.toHaveBeenCalled()
  })

  it('still saves when ElevenLabs cannot be reached', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('fetch failed')
    })
    await saveVerifiedElevenLabsSpeechApiKey(FAKE_KEY)
    expect(saveElevenLabsSpeechApiKey).toHaveBeenCalledWith(FAKE_KEY)
  })
})
