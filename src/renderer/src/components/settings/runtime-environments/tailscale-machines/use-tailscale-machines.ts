import { useCallback, useEffect, useState } from 'react'
import { useMountedRef } from '@/hooks/useMountedRef'
import type { TailscaleMachinesPreloadApi } from '../../../../../../preload/api/runtime/tailscale-machines-api'
import type {
  TailscaleMachine,
  TailscaleMachineList,
  TailscaleMachinePairFailure,
  TailscaleMachinePairResult
} from '../../../../../../shared/remote-runtime/tailscale-machines/tailscale-machine-contract'

export type TailscalePairSuccess = Extract<TailscaleMachinePairResult, { ok: true }>

export type TailscalePairFailureView = {
  failure: TailscaleMachinePairFailure
  message?: string
}

type ListState = { phase: 'loading' } | { phase: 'loaded'; list: TailscaleMachineList | null }

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  const next = { ...record }
  delete next[key]
  return next
}

export function useTailscaleMachines(
  api: TailscaleMachinesPreloadApi,
  onPaired: (result: TailscalePairSuccess) => Promise<void>
) {
  const mountedRef = useMountedRef()
  const [listState, setListState] = useState<ListState>({ phase: 'loading' })
  const [refreshing, setRefreshing] = useState(false)
  const [pairingId, setPairingId] = useState<string | null>(null)
  const [failures, setFailures] = useState<Record<string, TailscalePairFailureView>>({})

  const load = useCallback(async () => {
    let list: TailscaleMachineList | null
    try {
      list = await api.list()
    } catch {
      list = null
    }
    if (mountedRef.current) {
      setListState({ phase: 'loaded', list })
    }
  }, [api, mountedRef])

  // Settings mounts this section only when the servers page is shown.
  useEffect(() => {
    void load()
  }, [load])

  const refresh = async (): Promise<void> => {
    if (refreshing || pairingId) {
      return
    }
    setRefreshing(true)
    setFailures({})
    await load()
    if (mountedRef.current) {
      setRefreshing(false)
    }
  }

  const pair = async (machine: TailscaleMachine, sshUser: string | undefined): Promise<void> => {
    if (pairingId || refreshing) {
      return
    }
    setPairingId(machine.id)
    setFailures((current) => withoutKey(current, machine.id))
    let failure: TailscalePairFailureView | null = null
    try {
      const result = await api.pair({ machineId: machine.id, ...(sshUser ? { sshUser } : {}) })
      if (result.ok) {
        await onPaired(result)
      } else {
        failure = { failure: result.failure, message: result.message }
      }
    } catch {
      failure = { failure: 'add-failed' }
    }
    if (mountedRef.current) {
      setPairingId(null)
      if (failure) {
        const view = failure
        setFailures((current) => ({ ...current, [machine.id]: view }))
      }
    }
  }

  return {
    loading: listState.phase === 'loading',
    list: listState.phase === 'loaded' ? listState.list : null,
    refreshing,
    refresh,
    pairingId,
    failures,
    pair
  }
}
