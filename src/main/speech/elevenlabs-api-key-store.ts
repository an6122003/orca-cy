import {
  inCredentialFileOrder,
  credentialFileExists,
  stageCredentialFile
} from '../credentials/credential-file-io'
import { getSecretStore } from '../../shared/secure-storage/secret-store'
import { readCredentialFileProtection } from '../credentials/credential-file-protection'
import {
  classifyUnenvelopedCredential,
  type SecretAtRestProtection
} from '../../shared/secure-storage/secret-at-rest-protection'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const ELEVENLABS_SPEECH_TOKEN_FILE = 'elevenlabs-speech-token.enc'
let cachedElevenLabsSpeechApiKey: string | null = null

function getOrcaDir(): string {
  return join(homedir(), '.orca')
}

export function getElevenLabsKeyPath(): string {
  return join(getOrcaDir(), ELEVENLABS_SPEECH_TOKEN_FILE)
}

function mutationLock(): string {
  return `${getElevenLabsKeyPath()}.mutation`
}

export async function hasElevenLabsSpeechApiKey(): Promise<boolean> {
  // Existence checks avoid macOS keychain prompts during startup/settings refresh.
  return inCredentialFileOrder(mutationLock(), () => credentialFileExists(getElevenLabsKeyPath()))
}

/** Check host decryption: orcad may not open a desktop safeStorage key even when its file exists. */
export async function canReadElevenLabsSpeechApiKey(): Promise<boolean> {
  if (!(await hasElevenLabsSpeechApiKey())) {
    return false
  }
  try {
    await readElevenLabsSpeechApiKey()
    return true
  } catch {
    return false
  }
}

/** Stored protection, or null when no key exists. */
export async function getElevenLabsSpeechApiKeyProtection(): Promise<SecretAtRestProtection | null> {
  return inCredentialFileOrder(mutationLock(), () =>
    readCredentialFileProtection(getElevenLabsKeyPath())
  )
}

export async function saveElevenLabsSpeechApiKey(apiKey: string): Promise<void> {
  return inCredentialFileOrder(mutationLock(), async () => {
    const trimmed = apiKey.trim()
    if (!trimmed) {
      throw new Error('ElevenLabs API key is required')
    }
    const dir = getOrcaDir()
    if (!(await credentialFileExists(dir))) {
      await mkdir(dir, { recursive: true })
    }
    if (getSecretStore().isEncryptionAvailable()) {
      await stageCredentialFile(getElevenLabsKeyPath(), getSecretStore().encryptString(trimmed))
    } else {
      console.warn(
        '[speech] secret encryption unavailable — storing ElevenLabs speech key in plaintext'
      )
      await stageCredentialFile(getElevenLabsKeyPath(), trimmed)
    }
    cachedElevenLabsSpeechApiKey = trimmed
  })
}

export async function readElevenLabsSpeechApiKey(): Promise<string> {
  return inCredentialFileOrder(mutationLock(), async () => {
    if (cachedElevenLabsSpeechApiKey !== null) {
      return cachedElevenLabsSpeechApiKey
    }
    const keyPath = getElevenLabsKeyPath()
    if (!(await credentialFileExists(keyPath))) {
      throw new Error('ElevenLabs API key is not configured')
    }
    try {
      const raw = await readFile(keyPath)
      cachedElevenLabsSpeechApiKey = getSecretStore().isEncryptionAvailable()
        ? decryptOrPlaintext(raw)
        : plaintextOnly(raw)
      return cachedElevenLabsSpeechApiKey
    } catch {
      throw new Error('ElevenLabs API key could not be decrypted')
    }
  })
}

// Without sealing, another store's ciphertext cannot be a usable key.
function plaintextOnly(raw: Buffer): string {
  if (classifyUnenvelopedCredential(raw) !== 'plaintext') {
    throw new Error('sealed by another secret store')
  }
  return raw.toString('utf8')
}

// A key saved while sealing was unavailable stays plaintext until it is saved again.
function decryptOrPlaintext(raw: Buffer): string {
  try {
    return getSecretStore().decryptString(raw)
  } catch (error) {
    if (classifyUnenvelopedCredential(raw) === 'plaintext') {
      return raw.toString('utf8')
    }
    throw error
  }
}

export async function clearElevenLabsSpeechApiKey(): Promise<void> {
  return inCredentialFileOrder(mutationLock(), async () => {
    cachedElevenLabsSpeechApiKey = null
    await rm(getElevenLabsKeyPath(), { force: true })
  })
}
