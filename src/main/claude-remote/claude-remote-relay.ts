// One chat's link to a session running elsewhere. Orca talks to the bridge exactly as to a local
// `claude --input-format stream-json`; the relay posts the person's messages and answers to
// claude.ai and plays back the remote Claude Code's messages, which are the same stream-json.

import { randomUUID } from 'node:crypto'
import { claudeRemoteWorkerSessionId } from '../../shared/claude-remote/claude-remote-session-types'
import { ClaudeRemoteApiError, type ClaudeRemoteApi } from './claude-remote-api'
import {
  claudeRemoteSettingsReply,
  type ClaudeRemoteSessionSettings
} from './claude-remote-details'

const ACTIVE_POLL_MS = 700
const IDLE_POLL_MS = 2500
const ERROR_POLL_MS = 10_000
const CONTROL_TIMEOUT_MS = 25_000

/** Requests the remote Claude Code answers itself. */
const FORWARDED_REQUESTS = new Set([
  'interrupt',
  'set_permission_mode',
  'set_model',
  'set_max_thinking_tokens',
  'get_context_usage',
  'mcp_status',
  'stop_task',
  'background_tasks'
])
/** Requests about this view only. */
const LOCAL_REQUESTS = new Set(['set_prompt_suggestions_paused', 'rename_session'])
/** Requests the remote Claude Code asks of the people watching it. */
const WORKER_REQUESTS = new Set(['can_use_tool', 'elicitation'])

export type ClaudeRemoteRelayOptions = {
  providerSessionId: string
  remoteId: string
  api: ClaudeRemoteApi
  afterId: string | null
  workerSessionId: string | null
  write: (frame: Record<string, unknown>) => void
  /** The model and effort claude.ai reports for the session, which the chat shows as its own. */
  readSettings: () => Promise<ClaudeRemoteSessionSettings | null>
  /** How far the chat has read, so a reopened chat does not replay it. */
  onProgress: (lastEventId: string | null, workerSessionId: string | null) => void
}

type Timer = ReturnType<typeof setTimeout>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function failureText(error: unknown): string {
  if (error instanceof ClaudeRemoteApiError && error.needsSignIn) {
    return 'claude.ai signed this profile out. Sign in again in the Orca browser, then send again.'
  }
  return `Could not reach the session on claude.ai: ${error instanceof Error ? error.message : String(error)}`
}

export class ClaudeRemoteRelay {
  private afterId: string | null
  private workerSessionId: string | null
  private timer: Timer | null = null
  private stopped = false
  private polling = false
  private pollAgain = false
  private turnActive = false
  private readonly echoed = new Set<string>()
  private readonly pending = new Map<string, Timer>()
  private readonly workerRequests = new Set<string>()

  constructor(private readonly options: ClaudeRemoteRelayOptions) {
    this.afterId = options.afterId
    this.workerSessionId = options.workerSessionId
  }

  start(): void {
    this.schedule(0)
  }

  stop(): void {
    this.stopped = true
    if (this.timer) {
      clearTimeout(this.timer)
    }
    for (const timer of this.pending.values()) {
      clearTimeout(timer)
    }
    this.pending.clear()
  }

  /** One line Orca wrote to the bridge's stdin. */
  handleLine(line: string): void {
    let frame: unknown
    try {
      frame = JSON.parse(line)
    } catch {
      return
    }
    if (!isRecord(frame)) {
      return
    }
    if (frame.type === 'control_request') {
      this.handleRequest(frame)
    } else if (frame.type === 'control_response') {
      void this.answerWorker(frame)
    } else if (frame.type === 'user') {
      void this.sendUser(frame)
    }
  }

  private write(frame: Record<string, unknown>): void {
    if (!this.stopped) {
      this.options.write(frame)
    }
  }

  private respond(requestId: string, outcome: { response: unknown } | { error: string }): void {
    this.write({
      type: 'control_response',
      response:
        'error' in outcome
          ? { subtype: 'error', request_id: requestId, error: outcome.error }
          : { subtype: 'success', request_id: requestId, response: outcome.response }
    })
  }

  private handleRequest(frame: Record<string, unknown>): void {
    const requestId = text(frame.request_id)
    const request = isRecord(frame.request) ? frame.request : null
    const subtype = text(request?.subtype)
    if (!requestId || !request || !subtype) {
      return
    }
    if (subtype === 'initialize') {
      this.respond(requestId, {
        response: { commands: [], models: [], output_style: 'default', available_output_styles: [] }
      })
      return
    }
    if (LOCAL_REQUESTS.has(subtype)) {
      this.respond(requestId, { response: {} })
      return
    }
    if (subtype === 'get_settings') {
      void this.answerSettings(requestId)
      return
    }
    if (!FORWARDED_REQUESTS.has(subtype)) {
      this.respond(requestId, {
        error: `${subtype} is not available for a session on another computer.`
      })
      return
    }
    this.pending.set(
      requestId,
      setTimeout(() => {
        if (this.pending.delete(requestId)) {
          this.respond(requestId, { error: 'The remote session did not answer.' })
        }
      }, CONTROL_TIMEOUT_MS)
    )
    this.options.api
      .postEvent(this.options.remoteId, { type: 'control_request', request_id: requestId, request })
      .then(() => this.schedule(ACTIVE_POLL_MS))
      .catch((error: unknown) => {
        const timer = this.pending.get(requestId)
        if (timer) {
          clearTimeout(timer)
          this.pending.delete(requestId)
          this.respond(requestId, { error: failureText(error) })
        }
      })
  }

  /** Settings as Claude Code reports them, from what claude.ai says the session runs. */
  private async answerSettings(requestId: string): Promise<void> {
    try {
      const settings = await this.options.readSettings()
      this.respond(requestId, { response: claudeRemoteSettingsReply(settings) })
    } catch (error) {
      this.respond(requestId, { error: failureText(error) })
    }
  }

  /** The person's answer to the remote Claude Code's own question, such as a permission. */
  private async answerWorker(frame: Record<string, unknown>): Promise<void> {
    const response = isRecord(frame.response) ? frame.response : null
    const requestId = text(response?.request_id)
    if (requestId) {
      this.workerRequests.delete(requestId)
    }
    await this.options.api.postEvent(this.options.remoteId, frame).catch(() => undefined)
    this.schedule(ACTIVE_POLL_MS)
  }

  private async sendUser(frame: Record<string, unknown>): Promise<void> {
    const uuid = text(frame.uuid) ?? randomUUID()
    const payload = { ...frame, uuid, session_id: this.workerSessionId ?? '' }
    let failure: string | null = null
    try {
      await this.options.api.postEvent(this.options.remoteId, payload)
    } catch (error) {
      failure = failureText(error)
    }
    this.echoed.add(uuid)
    // Claude Code echoes a delivered message (--replay-user-messages); Orca waits for it.
    this.write({ ...frame, uuid, session_id: this.options.providerSessionId, isReplay: true })
    if (failure) {
      this.write(this.errorResult(failure))
      return
    }
    this.turnActive = true
    this.schedule(ACTIVE_POLL_MS)
  }

  private errorResult(message: string): Record<string, unknown> {
    return {
      type: 'result',
      subtype: 'error_during_execution',
      is_error: true,
      duration_ms: 0,
      duration_api_ms: 0,
      num_turns: 0,
      result: message,
      errors: [message],
      stop_reason: null,
      total_cost_usd: 0,
      usage: { input_tokens: 0, output_tokens: 0 },
      permission_denials: [],
      session_id: this.options.providerSessionId,
      uuid: randomUUID()
    }
  }

  private schedule(delayMs: number): void {
    if (this.stopped) {
      return
    }
    if (this.polling) {
      this.pollAgain = true
      return
    }
    if (this.timer) {
      clearTimeout(this.timer)
    }
    this.timer = setTimeout(() => {
      this.timer = null
      void this.poll()
    }, delayMs)
  }

  private async poll(): Promise<void> {
    if (this.stopped) {
      return
    }
    this.polling = true
    this.pollAgain = false
    let next = IDLE_POLL_MS
    try {
      const before = this.afterId
      let more = true
      while (more && !this.stopped) {
        const page = await this.options.api.readEvents(this.options.remoteId, this.afterId)
        for (const event of page.events) {
          this.forward(event)
        }
        this.afterId = page.lastId
        more = page.hasMore && page.events.length > 0
      }
      if (this.afterId !== before) {
        this.options.onProgress(this.afterId, this.workerSessionId)
      }
      next = this.turnActive || this.pending.size > 0 ? ACTIVE_POLL_MS : IDLE_POLL_MS
    } catch (error) {
      next = ERROR_POLL_MS
      if (this.turnActive) {
        this.turnActive = false
        this.write(this.errorResult(failureText(error)))
      }
    } finally {
      this.polling = false
    }
    this.schedule(this.pollAgain ? ACTIVE_POLL_MS : next)
  }

  /** Plays one remote event back to Orca, as this chat's own session. */
  private forward(event: Record<string, unknown>): void {
    const type = text(event.type)
    if (!type || event.historical === true) {
      return
    }
    this.workerSessionId = claudeRemoteWorkerSessionId(event) ?? this.workerSessionId
    if (type === 'control_request') {
      const subtype = isRecord(event.request) ? text(event.request.subtype) : null
      const requestId = text(event.request_id)
      // Other viewers' requests and the remote's own housekeeping are not this chat's.
      if (!subtype || !requestId || !WORKER_REQUESTS.has(subtype)) {
        return
      }
      this.workerRequests.add(requestId)
    } else if (type === 'control_response') {
      const requestId = isRecord(event.response) ? text(event.response.request_id) : null
      const timer = requestId ? this.pending.get(requestId) : undefined
      if (!requestId || !timer) {
        return
      }
      clearTimeout(timer)
      this.pending.delete(requestId)
    } else if (type === 'control_cancel_request') {
      const requestId = text(event.request_id)
      if (!requestId || !this.workerRequests.delete(requestId)) {
        return
      }
    } else if (type === 'user') {
      const uuid = text(event.uuid)
      if (uuid && this.echoed.has(uuid)) {
        return
      }
    } else if (type === 'result') {
      this.turnActive = false
    } else if (type === 'assistant') {
      this.turnActive = true
    }
    const frame: Record<string, unknown> = { ...event, session_id: this.options.providerSessionId }
    delete frame.created_at
    delete frame.historical
    this.write(frame)
  }
}
