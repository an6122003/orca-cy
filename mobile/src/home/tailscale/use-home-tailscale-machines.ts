// Home's Tailscale machines: the first connected computer that lists its tailnet reports them, and
// pairs one for this phone over SSH; the link it returns only ever opens the pair-confirm screen.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFocusEffect, useRouter } from 'expo-router'
import { TAILSCALE_MACHINES_PHONE_RUNTIME_CAPABILITY } from '../../../../src/shared/remote-runtime/tailscale-machines/tailscale-phone-pairing-contract'
import { useAppActive } from '../../hooks/use-now'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { namePairConfirmServer } from '../../pairing/pair-confirm-server-name'
import { extractPairingCodeFromUrl } from '../../pairing/pairing'
import { isHostNotConnectedError } from '../../query/host-query-errors'
import { hostReadClient } from '../../query/host-read-client'
import { decodeHostStatusReply, readHostStatusReply } from '../../query/host-status-query'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { isRpcDeliveryUnknown } from '../../transport/rpc/rpc-delivery-ambiguity'
import {
  firstTailscaleReport,
  tailscalePairProblemMessage,
  unpairedTailscaleMachines,
  type HomeTailscalePairProblem
} from './home-tailscale-machines'
import {
  tailscaleMachinePairPhoneWrite,
  tailscaleMachinesListRead,
  type HomeTailscaleMachine
} from './tailscale-machine-operations'

// The computer probes each machine's Orca port (1.5 s at most, all at once) before it answers.
const READ_OPTIONS = { timeoutMs: 20_000 }
// It reads Tailscale again, then waits on ssh (45 s at most) before it answers.
const PAIR_OPTIONS = { failWhenDisconnected: true, timeoutMs: 90_000 }
// Machines come online and start Orca while Home sits open.
const REFRESH_MS = 60_000

type ReportingHost = { hostId: string; name: string; client: RpcClient | null }

export type HomeTailscaleMachines = {
  /** The computer whose tailnet is listed; null hides the section. */
  reporter: { hostId: string; name: string } | null
  /** Machines this phone doesn't pair with yet. */
  machines: readonly HomeTailscaleMachine[]
  /** The machine whose link is being fetched. */
  pairingId: string | null
  /** A plain line per machine whose last Pair failed. */
  problems: Readonly<Record<string, string>>
  pair: (machine: HomeTailscaleMachine) => void
}

/** The computer's machines, or null when it can't list them: older, no Tailscale, or no answer. */
async function readTailscaleMachines(
  client: RpcClient
): Promise<readonly HomeTailscaleMachine[] | null> {
  const reader = hostReadClient(client)
  const capabilities = await readHostStatusReply(reader).then(
    (reply) => decodeHostStatusReply(reply)?.status?.capabilities ?? [],
    (): string[] => []
  )
  if (!capabilities.includes(TAILSCALE_MACHINES_PHONE_RUNTIME_CAPABILITY)) {
    return null
  }
  try {
    const list = tailscaleMachinesListRead.interpret(
      await tailscaleMachinesListRead.request(reader, undefined, READ_OPTIONS)
    )
    return list.state === 'ready' ? list.machines : null
  } catch {
    return null
  }
}

function pairProblemOf(error: unknown): HomeTailscalePairProblem {
  if (isHostNotConnectedError(error)) {
    return 'offline'
  }
  return isRpcDeliveryUnknown(error) ? 'timed-out' : 'failed'
}

export function useHomeTailscaleMachines(input: {
  /** Connected computers, in Home's order. */
  connectedHosts: readonly { id: string; name: string }[]
  clientOf: (hostId: string) => RpcClient | null
  /** Every computer this phone pairs with; their endpoints hide machines already paired. */
  savedHosts: readonly { endpoint: string }[]
  /** Feed is the shown tab. */
  active: boolean
}): HomeTailscaleMachines {
  const { connectedHosts, clientOf, savedHosts, active } = input
  const t = useMobileTranslation()
  const router = useRouter()
  const appActive = useAppActive()
  const [focused, setFocused] = useState(true)
  const focusedRef = useRef(true)
  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      focusedRef.current = true
      return () => {
        setFocused(false)
        focusedRef.current = false
      }
    }, [])
  )
  const [report, setReport] = useState<{
    hostId: string
    machines: readonly HomeTailscaleMachine[]
  } | null>(null)
  const [reads, setReads] = useState(0)
  // Counts finished reads, so the next one waits a full refresh after the last.
  const [settled, setSettled] = useState(0)
  const [pairingId, setPairingId] = useState<string | null>(null)
  const [problems, setProblems] = useState<Readonly<Record<string, string>>>({})

  // Home rebuilds its connected list on every connection tick; the same computers read once.
  const hosts = useMemo(
    (): ReportingHost[] =>
      connectedHosts.map((host) => ({
        hostId: host.id,
        name: host.name,
        client: clientOf(host.id)
      })),
    [connectedHosts, clientOf]
  )
  const hostsRef = useRef(hosts)
  useEffect(() => {
    hostsRef.current = hosts
  }, [hosts])
  const hostKey = hosts.map((host) => host.hostId).join('\n')
  const live = active && focused && appActive

  useEffect(() => {
    if (!live) {
      return undefined
    }
    let current = true
    void firstTailscaleReport(hostsRef.current, (host) =>
      host.client ? readTailscaleMachines(host.client) : Promise.resolve(null)
    ).then((found) => {
      if (!current) {
        return
      }
      setReport(found ? { hostId: found.host.hostId, machines: found.machines } : null)
      setSettled((count) => count + 1)
    })
    return () => {
      current = false
    }
  }, [hostKey, live, reads])

  useEffect(() => {
    if (!live || settled === 0) {
      return undefined
    }
    const timer = setTimeout(() => setReads((count) => count + 1), REFRESH_MS)
    return () => clearTimeout(timer)
  }, [live, settled])

  // A computer that went away lists nothing until the next read names another.
  const reportingHost = report ? hosts.find((host) => host.hostId === report.hostId) : undefined
  const reporterConnected = reportingHost !== undefined
  const machines = useMemo(
    () =>
      report && reporterConnected ? unpairedTailscaleMachines(report.machines, savedHosts) : [],
    [report, reporterConnected, savedHosts]
  )

  const pair = (machine: HomeTailscaleMachine): void => {
    const client = reportingHost?.client
    if (pairingId !== null || !reportingHost || !client) {
      return
    }
    const computer = reportingHost.name
    const fail = (problem: HomeTailscalePairProblem) =>
      setProblems((shown) => ({
        ...shown,
        [machine.id]: tailscalePairProblemMessage(problem, computer, t)
      }))
    setPairingId(machine.id)
    setProblems((shown) =>
      Object.fromEntries(Object.entries(shown).filter(([id]) => id !== machine.id))
    )
    void tailscaleMachinePairPhoneWrite
      .request(client, { machineId: machine.id }, PAIR_OPTIONS)
      .then((reply) => tailscaleMachinePairPhoneWrite.interpret(reply))
      .then(
        (result) => {
          if (!result.ok) {
            fail(result.failure)
            return
          }
          const code = extractPairingCodeFromUrl(result.pairingLink)
          if (!code) {
            fail('no-pairing-link')
            return
          }
          // Left Home meanwhile: no screen jumps in; a second tap gets the same unused offer.
          if (!focusedRef.current) {
            return
          }
          namePairConfirmServer(code, machine.hostName)
          // The confirm screen shows the machine's address and key; nothing pairs until Pair there.
          router.push({ pathname: '/pair-confirm', params: { code } })
        },
        (error: unknown) => fail(pairProblemOf(error))
      )
      .finally(() => setPairingId(null))
  }

  return {
    reporter: reportingHost ? { hostId: reportingHost.hostId, name: reportingHost.name } : null,
    machines,
    pairingId,
    problems,
    pair
  }
}
