import { afterEach, describe, expect, it, vi } from 'vitest'

import { getRuntimeConfig } from './runtime'

const atHost = (hostname: string) => vi.stubGlobal('window', { location: { hostname } })

describe('getRuntimeConfig mcpUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('uses MCP_URL when set', () => {
    vi.stubEnv('MCP_URL', '  https://mcp.example.test/mcp  ')
    atHost('blog.example.test')

    expect(getRuntimeConfig().mcpUrl).toBe('https://mcp.example.test/mcp')
  })

  it('uses the local MCP address on localhost', () => {
    vi.stubEnv('MCP_URL', '')
    atHost('localhost')

    expect(getRuntimeConfig().mcpUrl).toBe('http://127.0.0.1:8090/mcp')
  })

  it('uses the production address elsewhere', () => {
    vi.stubEnv('MCP_URL', '')
    atHost('blog.example.test')

    expect(getRuntimeConfig().mcpUrl).toBe('https://blog-mcp.connortran.io.vn/mcp')
  })

  it('keeps the API host rules unchanged', () => {
    vi.stubEnv('BE_HOST', 'http://lan:8080')
    expect(getRuntimeConfig().beHost).toBe('http://lan:8080')
  })
})
