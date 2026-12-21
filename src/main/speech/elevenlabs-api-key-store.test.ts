import type * as OsModule from 'node:os'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { _resetSecretStoreForTests, setSecretStore } from '../../shared/secure-storage/secret-store'

const home = vi.hoisted((): { dir: string } => ({ dir: '' }))
vi.mock('node:os', async (importOriginal) => {
  const actual = await importOriginal<typeof OsModule>()
  return { ...actual, homedir: () => home.dir }
})

const FAKE_KEY = 'sk_fake0123456789abcdef'
let decryptCalls = 0

beforeEach(() => {
  vi.resetModules()
  decryptCalls = 0
  home.dir = mkdtempSync(join(tmpdir(), 'orca-elevenlabs-key-test-'))
  setSecretStore({
    isEncryptionAvailable: () => true,
    describeProtectionGap: () => null,
    describeSealing: () => ({ kind: 'os-keychain' }),
    encryptString: (value) => Buffer.from(`sealed:${Buffer.from(value).toString('base64')}`),
    decryptString: (value) => {
      decryptCalls += 1
      if (!value.toString().startsWith('sealed:')) {
        throw new Error('synthetic decrypt failure')
      }
      return Buffer.from(value.toString().slice(7), 'base64').toString()
    }
  })
})

afterEach(() => {
  _resetSecretStoreForTests()
  rmSync(home.dir, { recursive: true, force: true })
})

describe('ElevenLabs speech key store', () => {
  it('seals the key in its own file and checks existence without decrypting', async () => {
    const store = await import('./elevenlabs-api-key-store')
    expect(await store.hasElevenLabsSpeechApiKey()).toBe(false)
    await store.saveElevenLabsSpeechApiKey(` ${FAKE_KEY} `)

    const path = join(home.dir, '.orca', 'elevenlabs-speech-token.enc')
    expect(store.getElevenLabsKeyPath()).toBe(path)
    expect(readFileSync(path).toString()).not.toContain(FAKE_KEY)

    // A fresh module has no cached key: existence checks must not touch the keychain.
    vi.resetModules()
    const fresh = await import('./elevenlabs-api-key-store')
    expect(await fresh.hasElevenLabsSpeechApiKey()).toBe(true)
    expect(decryptCalls).toBe(0)
    expect(await fresh.readElevenLabsSpeechApiKey()).toBe(FAKE_KEY)
    expect(decryptCalls).toBe(1)

    await fresh.clearElevenLabsSpeechApiKey()
    expect(await fresh.hasElevenLabsSpeechApiKey()).toBe(false)
    await expect(fresh.readElevenLabsSpeechApiKey()).rejects.toThrow('not configured')
  })

  it('resolves the ElevenLabs model to Scribe v2 with the stored key', async () => {
    const store = await import('./elevenlabs-api-key-store')
    const target = await import('./cloud-transcription-target')
    expect(await target.hasCloudSpeechCredentials('elevenlabs')).toBe(false)
    expect(await target.canReadCloudSpeechCredentials('elevenlabs')).toBe(false)
    await store.saveElevenLabsSpeechApiKey(FAKE_KEY)

    expect(await target.hasCloudSpeechCredentials('elevenlabs')).toBe(true)
    expect(await target.canReadCloudSpeechCredentials('elevenlabs')).toBe(true)
    // The OpenAI key is a different file; saving one never readies the other provider.
    expect(await target.hasCloudSpeechCredentials('openai')).toBe(false)
    expect(await target.resolveCloudTranscriptionTarget('elevenlabs-scribe-v2')).toEqual({
      api: 'elevenlabs',
      url: 'https://api.elevenlabs.io/v1/speech-to-text',
      model: 'scribe_v2',
      apiKey: FAKE_KEY,
      label: 'ElevenLabs'
    })
  })
})
