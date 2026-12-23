import { useCallback, useEffect, useRef, useState } from 'react'
import { isTuiAgent } from '../../../src/shared/agent-launch/catalog/tui-agent-config'
import { useHostClient } from '../transport/connection/host-client-hooks'
import { useRouteHandoff } from '../navigation/route-handoff'
import { STANDALONE_SESSION_PARAM } from '../navigation/host-stack-navigation'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useRouteShown } from '../navigation/route-shown'
import { useAppActive } from '../hooks/use-now'
import {
  mobileStructuredSessionHref,
  openMobileStructuredSession
} from '../session/native-chat/agent-session/open-mobile-structured-session'
import { resumeMobileStructuredAgentSession } from '../session/native-chat/agent-session/mobile-structured-agent-session-launch'
import {
  sessionsViewCloudRead,
  sessionsViewSnapshotRead,
  type MobileSessionsViewBot,
  type MobileSessionsViewChat,
  type MobileSessionsViewCloudProfile,
  type MobileSessionsViewProfile,
  type MobileSessionsViewGroup,
  type MobileSessionsViewRow
} from './sessions-view-operations'
import { sessionsViewFailureText } from './sessions-view-failure-text'
import { sessionsViewRowResume } from './sessions-view-row-resume'
import { useMobileCloudSessionActions } from './use-mobile-cloud-session-actions'

const READ_OPTIONS = { failWhenDisconnected: true, timeoutMs: 60_000 }
// The list is the sidebar's own published rows, cheap to read; cloud sessions ask claude.ai.
const LIST_POLL_MS = 10_000
const CLOUD_POLL_MS = 60_000

/** The computer's Sessions list and cloud sessions, and opening a row as a chat on the phone.
 *  While `enabled` and shown, it keeps reading them, as the sidebar keeps its own current. */
export function useMobileSessionsView(
  hostId: string | undefined,
  showToast: (text: string) => void,
  enabled = true,
  /** Opened from Home, which spans computers: Back returns there, not to this computer's list. */
  standalone = false
) {
  const t = useMobileTranslation()
  const router = useRouteHandoff()
  const { client, state: connState } = useHostClient(hostId)
  const connected = connState === 'connected'
  const shown = useRouteShown()
  const active = useAppActive()
  const live = enabled && connected && shown && active
  // undefined: not read yet; null: the computer's Sessions list was never shown.
  const [groups, setGroups] = useState<MobileSessionsViewGroup[] | null | undefined>(undefined)
  const [profiles, setProfiles] = useState<MobileSessionsViewCloudProfile[] | undefined>(undefined)
  // The computer's own bots, which a cloud session can be given to.
  const [cloudBots, setCloudBots] = useState<readonly MobileSessionsViewBot[]>([])
  // The Claude Desktop profiles the switch offers; fewer than two shows no switch.
  const [switchProfiles, setSwitchProfiles] = useState<readonly MobileSessionsViewProfile[]>([])
  const [error, setError] = useState<string | null>(null)
  const [cloudError, setCloudError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [listReadAt, setListReadAt] = useState(0)
  const [cloudReadAt, setCloudReadAt] = useState(0)
  const mounted = useRef(true)
  const listGeneration = useRef(0)
  const cloudGeneration = useRef(0)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const readList = useCallback(async () => {
    if (!client) {
      return
    }
    const generation = ++listGeneration.current
    const current = () => mounted.current && generation === listGeneration.current
    try {
      const { snapshot } = sessionsViewSnapshotRead.interpret(
        await sessionsViewSnapshotRead.request(client, undefined, READ_OPTIONS)
      )
      if (current()) {
        setGroups(snapshot?.groups ?? null)
        setSwitchProfiles(snapshot?.profiles ?? [])
        setError(null)
      }
    } catch (failure) {
      if (current()) {
        setError(
          sessionsViewFailureText(
            failure,
            t('sessionsView.readFailed', "Couldn't read the sessions.")
          )
        )
      }
    } finally {
      if (current()) {
        setListReadAt(Date.now())
      }
    }
  }, [client, t])

  const readCloud = useCallback(async () => {
    if (!client) {
      return
    }
    const generation = ++cloudGeneration.current
    const current = () => mounted.current && generation === cloudGeneration.current
    try {
      const reply = sessionsViewCloudRead.interpret(
        await sessionsViewCloudRead.request(client, undefined, READ_OPTIONS)
      )
      if (current()) {
        setProfiles(reply.profiles)
        setCloudBots(reply.bots ?? [])
        setCloudError(null)
      }
    } catch (failure) {
      if (current()) {
        setCloudError(
          sessionsViewFailureText(
            failure,
            t('sessionsView.cloudFailed', "Couldn't list cloud sessions.")
          )
        )
      }
    } finally {
      if (current()) {
        setCloudReadAt(Date.now())
      }
    }
  }, [client, t])

  const refresh = useCallback(async () => {
    setRefreshing(true)
    await Promise.all([readList(), readCloud()])
    if (mounted.current) {
      setRefreshing(false)
    }
  }, [readCloud, readList])

  useEffect(() => {
    if (live) {
      void refresh()
    }
  }, [live, refresh])

  // Each read schedules the next one, so a slow computer is never asked twice at once.
  useEffect(() => {
    if (!live || listReadAt === 0) {
      return
    }
    const timer = setTimeout(() => void readList(), LIST_POLL_MS)
    return () => clearTimeout(timer)
  }, [live, listReadAt, readList])

  useEffect(() => {
    if (!live || cloudReadAt === 0) {
      return
    }
    const timer = setTimeout(() => void readCloud(), CLOUD_POLL_MS)
    return () => clearTimeout(timer)
  }, [live, cloudReadAt, readCloud])

  const openChat = useCallback(
    async (chat: MobileSessionsViewChat, agent: string) => {
      if (!client || !hostId) {
        return
      }
      const result = await openMobileStructuredSession({
        client,
        source: { kind: 'history', structuredSession: chat, agent },
        current: () => mounted.current
      })
      if (result.kind === 'opened') {
        const href = mobileStructuredSessionHref(hostId, result.target)
        router.push(standalone ? `${href}&${STANDALONE_SESSION_PARAM}=1` : href)
      } else if (result.kind === 'failed') {
        throw new Error(t('sessionsView.openFailed', "Couldn't open this chat."))
      }
    },
    [client, hostId, router, standalone, t]
  )

  // One open at a time; the row shows a spinner while it runs.
  const run = useCallback(
    async (id: string, work: () => Promise<void>) => {
      if (busyId !== null) {
        return
      }
      setBusyId(id)
      try {
        await work()
      } catch (failure) {
        if (mounted.current) {
          showToast(
            sessionsViewFailureText(
              failure,
              t('sessionsView.openFailed', "Couldn't open this chat.")
            )
          )
        }
      } finally {
        if (mounted.current) {
          setBusyId(null)
        }
      }
    },
    [busyId, showToast, t]
  )

  const openRow = useCallback(
    (row: MobileSessionsViewRow) =>
      run(row.id, async () => {
        if (row.chat) {
          await openChat(row.chat, row.agent)
          return
        }
        const opensOnComputer = () =>
          new Error(
            t(
              'sessionsView.opensOnComputer',
              'This session opens only on the computer, in the app that started it.'
            )
          )
        if (!client || !isTuiAgent(row.agent)) {
          throw opensOnComputer()
        }
        // No resume yet: the computer may add the session's folder to Orca first.
        const resume = await sessionsViewRowResume(client, row, opensOnComputer)
        const created = await resumeMobileStructuredAgentSession(
          client,
          resume.workspaceId,
          row.agent,
          { providerSessionId: resume.providerSessionId }
        )
        if (created.kind !== 'created') {
          throw new Error(created.message)
        }
        await openChat({ sessionId: created.sessionId, workspaceId: resume.workspaceId }, row.agent)
        void refresh()
      }),
    [client, openChat, refresh, run, t]
  )

  const cloudActions = useMobileCloudSessionActions({
    client,
    openChat,
    refresh,
    run,
    showToast,
    setProfiles,
    readCloud
  })

  return {
    hostId,
    client,
    connState,
    groups,
    profiles,
    cloudBots,
    switchProfiles,
    error,
    cloudError,
    refreshing,
    busyId,
    refresh,
    openRow,
    ...cloudActions
  }
}
