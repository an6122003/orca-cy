import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const SPEECH_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['speech', 'openai-key', 'status'],
    summary: 'Show whether this host has an OpenAI key for cloud voice dictation',
    usage: 'orca speech openai-key status [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['orca speech openai-key status --json']
  },
  {
    path: ['speech', 'openai-key', 'set'],
    summary: 'Save the OpenAI key cloud voice dictation uses on this host, read from stdin',
    usage: 'orca speech openai-key set [--json] < key-file',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: [
      'Reads the key from stdin so it never lands in shell history or a process list.',
      'The host that runs dictation seals it, so a headless `orca serve` host can use it.'
    ],
    examples: [
      'printf %s "$OPENAI_API_KEY" | orca speech openai-key set',
      '$env:OPENAI_API_KEY | orca speech openai-key set'
    ]
  },
  {
    path: ['speech', 'openai-key', 'clear'],
    summary: 'Remove the OpenAI key cloud voice dictation uses on this host',
    usage: 'orca speech openai-key clear [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['orca speech openai-key clear']
  },
  {
    path: ['speech', 'elevenlabs-key', 'status'],
    summary: 'Show whether this host has an ElevenLabs key for cloud voice dictation',
    usage: 'orca speech elevenlabs-key status [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['orca speech elevenlabs-key status --json']
  },
  {
    path: ['speech', 'elevenlabs-key', 'set'],
    summary: 'Save the ElevenLabs key cloud voice dictation uses on this host, read from stdin',
    usage: 'orca speech elevenlabs-key set [--json] < key-file',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: [
      'Reads the key from stdin so it never lands in shell history or a process list.',
      'The key needs the Speech to Text permission; the host checks it with ElevenLabs first.'
    ],
    examples: [
      'printf %s "$ELEVENLABS_API_KEY" | orca speech elevenlabs-key set',
      '$env:ELEVENLABS_API_KEY | orca speech elevenlabs-key set'
    ]
  },
  {
    path: ['speech', 'elevenlabs-key', 'clear'],
    summary: 'Remove the ElevenLabs key cloud voice dictation uses on this host',
    usage: 'orca speech elevenlabs-key clear [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['orca speech elevenlabs-key clear']
  }
]
