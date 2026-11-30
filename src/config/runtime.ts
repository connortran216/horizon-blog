/**
 * Runtime configuration that determines values based on the current environment
 * This allows the app to work correctly in both development and production
 * without relying on build-time environment variables
 */

export const getRuntimeConfig = () => {
  const envBeHost = import.meta.env.BE_HOST?.trim()
  const envMcpUrl = import.meta.env.MCP_URL?.trim()

  const hostname = typeof window === 'undefined' ? '' : window.location.hostname
  const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === ''

  return {
    beHost:
      envBeHost || (isLocalhost ? 'http://localhost:8080' : 'https://blog-api.connortran.io.vn'),
    /** The Writer MCP address shown to writers on the AI agent connections page. */
    mcpUrl:
      envMcpUrl ||
      (isLocalhost ? 'http://127.0.0.1:8090/mcp' : 'https://blog-mcp.connortran.io.vn/mcp'),
  }
}
