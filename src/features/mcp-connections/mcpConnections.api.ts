import { apiService } from '../../core/services/api.service'
import type { ApiRequestOptions } from '../../core/types/auth.types'
import type { ApiMcpConnection, ApiMcpConnectionList } from './mcpConnections.types'

export interface McpConnectionsHttpClient {
  get<T>(
    endpoint: string,
    params?: Record<string, unknown>,
    options?: ApiRequestOptions,
  ): Promise<T>
  delete<T>(endpoint: string, data?: unknown, options?: ApiRequestOptions): Promise<T>
}

/** The signed-in user's connected AI apps. The path is always `/users/me`, never a username. */
export const listMcpConnections = async (
  { signal }: { signal?: AbortSignal } = {},
  http: McpConnectionsHttpClient = apiService,
): Promise<ApiMcpConnection[]> => {
  const response = await http.get<ApiMcpConnectionList>('/users/me/mcp-connections', undefined, {
    signal,
  })

  return Array.isArray(response?.data) ? response.data : []
}

export const disconnectMcpConnection = async (
  clientId: string,
  http: McpConnectionsHttpClient = apiService,
): Promise<void> => {
  await http.delete<unknown>(`/users/me/mcp-connections/${encodeURIComponent(clientId)}`)
}
