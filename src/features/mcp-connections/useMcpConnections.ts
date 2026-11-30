import { useCallback, useEffect, useRef, useState } from 'react'

import { useAuth } from '../../context/AuthContext'
import { AuthStatus } from '../../core/types/auth.types'
import { disconnectMcpConnection, listMcpConnections } from './mcpConnections.api'
import {
  LIST_FAILED_TEXT,
  alreadyDisconnectedStatus,
  disconnectFailedText,
  disconnectOutcome,
  disconnectedStatus,
  mcpErrorText,
  toMcpConnections,
} from './mcpConnections.logic'
import type { ApiMcpConnection, McpConnection } from './mcpConnections.types'

export interface McpConnectionsApi {
  list: (options: { signal?: AbortSignal }) => Promise<ApiMcpConnection[]>
  disconnect: (clientId: string) => Promise<void>
}

const defaultApi: McpConnectionsApi = {
  list: (options) => listMcpConnections(options),
  disconnect: (clientId) => disconnectMcpConnection(clientId),
}

const isAbort = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'

/**
 * The page's data: the signed-in user's connected apps and one disconnect at a time. Everything
 * belongs to the viewer who loaded it; a different viewer starts from nothing, and an answer to an
 * earlier viewer's request is dropped.
 */
export const useMcpConnections = ({ api = defaultApi }: { api?: McpConnectionsApi } = {}) => {
  const { status, user } = useAuth()
  const viewerId = status === AuthStatus.AUTHENTICATED && user ? user.id : null

  const [items, setItems] = useState<McpConnection[]>([])
  const [loading, setLoading] = useState(viewerId !== null)
  const [listError, setListError] = useState<string | null>(null)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState('')

  /** Bumped by every viewer change and unmount: an older answer is dropped. */
  const epoch = useRef(0)
  const controller = useRef<AbortController | undefined>(undefined)
  const busy = useRef(false)
  const itemsRef = useRef<McpConnection[]>([])
  itemsRef.current = items

  const fetchList = useCallback(
    (mine: number, silent: boolean) => {
      controller.current?.abort()
      const next = new AbortController()
      controller.current = next
      if (!silent) {
        setLoading(true)
        setListError(null)
      }

      return api
        .list({ signal: next.signal })
        .then((rows) => {
          if (mine !== epoch.current) return
          setItems(toMcpConnections(rows))
          setListError(null)
          setLoading(false)
        })
        .catch((error: unknown) => {
          if (mine !== epoch.current || isAbort(error)) return
          setListError(mcpErrorText(error, LIST_FAILED_TEXT))
          setLoading(false)
        })
    },
    [api],
  )

  useEffect(() => {
    const mine = ++epoch.current
    setItems([])
    setListError(null)
    setConfirmingId(null)
    setSubmitting(false)
    setConfirmError(null)
    setStatusMessage('')
    busy.current = false
    if (viewerId === null) {
      setLoading(false)
      return undefined
    }
    void fetchList(mine, false)

    return () => {
      epoch.current += 1
      controller.current?.abort()
    }
  }, [viewerId, fetchList])

  const retry = useCallback(() => {
    if (viewerId === null) return
    void fetchList(epoch.current, false)
  }, [viewerId, fetchList])

  const startDisconnect = useCallback((clientId: string) => {
    if (busy.current) return
    setConfirmingId(clientId)
    setConfirmError(null)
  }, [])

  const cancelDisconnect = useCallback(() => {
    if (busy.current) return
    setConfirmingId(null)
    setConfirmError(null)
  }, [])

  const confirmDisconnect = useCallback(async () => {
    if (busy.current || confirmingId === null) return
    const target = itemsRef.current.find((item) => item.clientId === confirmingId)
    if (!target) return
    const mine = epoch.current
    busy.current = true
    setSubmitting(true)
    setConfirmError(null)

    let failure: unknown = null
    try {
      await api.disconnect(target.clientId)
    } catch (error) {
      failure = error
    }
    if (mine !== epoch.current) return
    busy.current = false
    setSubmitting(false)

    const outcome = disconnectOutcome(failure)
    if (outcome === 'failed') {
      setConfirmError(mcpErrorText(failure, disconnectFailedText(target.name)))
      return
    }
    setConfirmingId(null)
    setStatusMessage(
      outcome === 'done' ? disconnectedStatus(target.name) : alreadyDisconnectedStatus(target.name),
    )
    await fetchList(mine, true)
  }, [api, confirmingId, fetchList])

  return {
    items,
    loading,
    listError,
    confirmingId,
    submitting,
    confirmError,
    statusMessage,
    retry,
    startDisconnect,
    cancelDisconnect,
    confirmDisconnect,
  }
}
