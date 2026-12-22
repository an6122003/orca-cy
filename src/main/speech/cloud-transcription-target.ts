import type { SpeechModelProvider } from '../../shared/speech/speech-types'
import { getCatalogModel, replaceRetiredSpeechModelId } from './model-catalog'
import {
  canReadOpenAiSpeechApiKey,
  hasOpenAiSpeechApiKey,
  readOpenAiSpeechApiKey
} from './openai-api-key-store'
import {
  canReadOpenAiCompatibleSpeechProvider,
  hasOpenAiCompatibleSpeechProvider,
  readOpenAiCompatibleSpeechProvider
} from './openai-compatible-speech-provider-store'
import { openAiCompatibleTranscriptionUrl } from '../../shared/speech/openai-compatible-endpoint'
import {
  canReadElevenLabsSpeechApiKey,
  hasElevenLabsSpeechApiKey,
  readElevenLabsSpeechApiKey
} from './elevenlabs-api-key-store'
import {
  ELEVENLABS_TRANSCRIPTION_MODEL,
  ELEVENLABS_TRANSCRIPTION_URL
} from './elevenlabs-transcription-client'

export const OPENAI_TRANSCRIPTION_URL = 'https://api.openai.com/v1/audio/transcriptions'

const OPENAI_TRANSCRIPTION_MODEL_BY_ID: Record<string, string> = {
  'openai-gpt-transcribe': 'gpt-transcribe'
}

export type CloudTranscriptionTarget = {
  /** Which request shape to send: OpenAI's (also compatible servers) or ElevenLabs'. */
  api: 'openai' | 'elevenlabs'
  url: string
  model: string
  /** Empty when the server takes no key. */
  apiKey: string
  /** Names the service in errors. */
  label: string
  /** Only built-in OpenAI gpt-transcribe targets accept `keywords[]`; compatible servers keep their existing form. */
  supportsKeywords?: boolean
}

export async function hasCloudSpeechCredentials(provider: SpeechModelProvider): Promise<boolean> {
  switch (provider) {
    case 'openai':
      return await hasOpenAiSpeechApiKey()
    case 'openai-compatible':
      return await hasOpenAiCompatibleSpeechProvider()
    case 'elevenlabs':
      return await hasElevenLabsSpeechApiKey()
    case 'local':
      return false
  }
}

/** Headless hosts can't raise keychain prompts, so their readiness verifies decryption. */
export async function canReadCloudSpeechCredentials(
  provider: SpeechModelProvider
): Promise<boolean> {
  switch (provider) {
    case 'openai':
      return await canReadOpenAiSpeechApiKey()
    case 'openai-compatible':
      return await canReadOpenAiCompatibleSpeechProvider()
    case 'elevenlabs':
      return await canReadElevenLabsSpeechApiKey()
    case 'local':
      return false
  }
}

/** Reads the key (and the compatible provider's URL) only when audio is ready to upload. */
export async function resolveCloudTranscriptionTarget(
  modelId: string
): Promise<CloudTranscriptionTarget> {
  const catalogProvider = getCatalogModel(modelId)?.provider
  if (catalogProvider === 'openai-compatible') {
    const provider = await readOpenAiCompatibleSpeechProvider()
    if (!provider) {
      throw new Error('The OpenAI-compatible speech provider is not set up')
    }
    const url = openAiCompatibleTranscriptionUrl(provider.baseUrl)
    return {
      api: 'openai',
      url,
      model: provider.model,
      apiKey: provider.apiKey,
      label: new URL(url).host
    }
  }
  if (catalogProvider === 'elevenlabs') {
    return {
      api: 'elevenlabs',
      url: ELEVENLABS_TRANSCRIPTION_URL,
      model: ELEVENLABS_TRANSCRIPTION_MODEL,
      apiKey: await readElevenLabsSpeechApiKey(),
      label: 'ElevenLabs'
    }
  }
  // Settings load already moves retired ids; this catches a caller still holding one.
  const model = OPENAI_TRANSCRIPTION_MODEL_BY_ID[replaceRetiredSpeechModelId(modelId)]
  if (!model) {
    throw new Error(`Unknown OpenAI transcription model: ${modelId}`)
  }
  return {
    api: 'openai',
    url: OPENAI_TRANSCRIPTION_URL,
    model,
    apiKey: await readOpenAiSpeechApiKey(),
    label: 'OpenAI',
    supportsKeywords: /^gpt-(live-)?transcribe/.test(model)
  }
}
