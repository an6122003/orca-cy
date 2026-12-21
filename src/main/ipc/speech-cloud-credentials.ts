import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'
import {
  clearOpenAiSpeechApiKey,
  getOpenAiSpeechApiKeyProtection,
  hasOpenAiSpeechApiKey
} from '../speech/openai-api-key-store'
import {
  saveVerifiedOpenAiCompatibleSpeechProvider,
  saveVerifiedOpenAiSpeechApiKey
} from '../speech/openai-api-key-verification'
import {
  clearElevenLabsSpeechApiKey,
  getElevenLabsSpeechApiKeyProtection,
  hasElevenLabsSpeechApiKey
} from '../speech/elevenlabs-api-key-store'
import { saveVerifiedElevenLabsSpeechApiKey } from '../speech/elevenlabs-api-key-verification'
import {
  clearOpenAiCompatibleSpeechProvider,
  summarizeOpenAiCompatibleSpeechProvider
} from '../speech/openai-compatible-speech-provider-store'
import type { OpenAiCompatibleSpeechProvider } from '../../shared/speech/speech-types'

/** Cloud speech keys and the compatible provider; status reads check files only, never the keychain. */
export function registerSpeechCloudCredentialHandlers(ipc: IpcHandleRegistrar): void {
  ipc.handle('speech:getOpenAiApiKeyStatus', async () => ({
    configured: await hasOpenAiSpeechApiKey(),
    protection: await getOpenAiSpeechApiKeyProtection()
  }))
  ipc.handle('speech:saveOpenAiApiKey', async (_event, apiKey: string) => {
    await saveVerifiedOpenAiSpeechApiKey(apiKey)
    return { configured: true, protection: await getOpenAiSpeechApiKeyProtection() }
  })
  ipc.handle('speech:clearOpenAiApiKey', async () => {
    await clearOpenAiSpeechApiKey()
    return { configured: false, protection: null }
  })
  ipc.handle('speech:getElevenLabsApiKeyStatus', async () => ({
    configured: await hasElevenLabsSpeechApiKey(),
    protection: await getElevenLabsSpeechApiKeyProtection()
  }))
  ipc.handle('speech:saveElevenLabsApiKey', async (_event, apiKey: string) => {
    await saveVerifiedElevenLabsSpeechApiKey(apiKey)
    return { configured: true, protection: await getElevenLabsSpeechApiKeyProtection() }
  })
  ipc.handle('speech:clearElevenLabsApiKey', async () => {
    await clearElevenLabsSpeechApiKey()
    return { configured: false, protection: null }
  })
  ipc.handle('speech:getOpenAiCompatibleProvider', async () => {
    try {
      return await summarizeOpenAiCompatibleSpeechProvider()
    } catch {
      return null
    }
  })
  ipc.handle(
    'speech:saveOpenAiCompatibleProvider',
    (_event, input: OpenAiCompatibleSpeechProvider) =>
      saveVerifiedOpenAiCompatibleSpeechProvider(input)
  )
  ipc.handle('speech:clearOpenAiCompatibleProvider', () => clearOpenAiCompatibleSpeechProvider())
}
