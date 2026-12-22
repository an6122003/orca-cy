// A remote session's chat runs Orca's own `claude-remote-bridge` in place of `claude`. The bridge
// is a hidden command of the `orca` CLI in this install, run by Orca's own executable, so it needs
// nothing else installed on any platform.

import { join } from 'node:path'
import { getAppEnvironment, hasAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import {
  CLAUDE_REMOTE_BRIDGE_COMMAND,
  CLAUDE_REMOTE_ENDPOINT_ENV,
  CLAUDE_REMOTE_TOKEN_ENV
} from '../../shared/claude-remote/claude-remote-session-types'
import type { StructuredAgentCommand } from '../native-chat/agent-launch/structured-agent-command-resolution'
import type { ClaudeEnvDeps } from '../claude/structured/launch/claude-structured-child-env'
import { claudeRemoteBinding } from './claude-remote-registry'
import { claudeRemoteRelayEndpoint, issueClaudeRemoteToken } from './claude-remote-relay-server'

export type ClaudeRemoteLaunch = { command: StructuredAgentCommand; env: Record<string, string> }

/** The program the chat runs for the bridge: Orca's CLI entry beside this app. */
function cliEntryPath(): string {
  const environment = getAppEnvironment()
  return environment.isPackaged()
    ? join(process.resourcesPath, 'app.asar.unpacked', 'out', 'cli', 'index.js')
    : join(environment.getAppPath(), 'out', 'cli', 'index.js')
}

/** Null unless the conversation is a remote session's chat. */
export async function claudeRemoteLaunch(
  providerSessionId: string
): Promise<ClaudeRemoteLaunch | null> {
  if (!hasAppEnvironment() || !(await claudeRemoteBinding(providerSessionId))) {
    return null
  }
  const env = {
    [CLAUDE_REMOTE_ENDPOINT_ENV]: await claudeRemoteRelayEndpoint(),
    [CLAUDE_REMOTE_TOKEN_ENV]: issueClaudeRemoteToken(providerSessionId)
  }
  const bridge = [cliEntryPath(), CLAUDE_REMOTE_BRIDGE_COMMAND]
  const configuredProgram = 'claude.ai'
  if (process.platform === 'win32') {
    // Orca's executable runs its CLI under Node when the CLI entry is its first argument.
    return { command: { command: process.execPath, prefixArgs: bridge, configuredProgram }, env }
  }
  // Orca clears ELECTRON_RUN_AS_NODE from chat children, so the shell sets it for this one.
  return {
    command: {
      command: '/bin/sh',
      prefixArgs: ['-c', 'ELECTRON_RUN_AS_NODE=1 exec "$0" "$@"', process.execPath, ...bridge],
      configuredProgram
    },
    env
  }
}

/** What a chat runs and with which variables: the bridge for a remote session, else its own CLI. */
export function claudeLaunchProgramDeps(
  remote: ClaudeRemoteLaunch | null,
  resolveCommand: ClaudeEnvDeps['resolveCommand'],
  launchEnv: () => Record<string, string> | undefined
): Pick<ClaudeEnvDeps, 'resolveCommand' | 'resolveEnv'> {
  if (remote) {
    return {
      resolveCommand: () => remote.command,
      resolveEnv: () => ({ ...launchEnv(), ...remote.env })
    }
  }
  return { ...(resolveCommand ? { resolveCommand } : {}), resolveEnv: launchEnv }
}
