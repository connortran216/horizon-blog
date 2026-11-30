import { afterEach, describe, expect, it, vi } from 'vitest'

import viteConfigSource from '../../vite.config.ts?raw'
import { getRuntimeConfig } from './runtime'

const atHost = (hostname: string) => vi.stubGlobal('window', { location: { hostname } })

describe('getRuntimeConfig mcpUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('uses BE_MCP_URL when set', () => {
    vi.stubEnv('BE_MCP_URL', '  https://mcp.example.test/mcp  ')
    atHost('blog.example.test')

    expect(getRuntimeConfig().mcpUrl).toBe('https://mcp.example.test/mcp')
  })

  it('uses the local MCP address on localhost', () => {
    vi.stubEnv('BE_MCP_URL', '')
    atHost('localhost')

    expect(getRuntimeConfig().mcpUrl).toBe('http://127.0.0.1:8090/mcp')
  })

  it('is null elsewhere when nothing is configured', () => {
    vi.stubEnv('BE_MCP_URL', '')
    atHost('blog.example.test')

    expect(getRuntimeConfig().mcpUrl).toBeNull()
  })

  it('keeps the API host rules unchanged', () => {
    vi.stubEnv('BE_HOST', 'http://lan:8080')
    expect(getRuntimeConfig().beHost).toBe('http://lan:8080')
  })

  it('passes the Vite envPrefix filter, so the variable reaches the client', () => {
    const declared = /envPrefix:\s*\[([^\]]*)\]/.exec(viteConfigSource)?.[1] ?? ''
    const prefixes = [...declared.matchAll(/'([^']+)'/g)].map((match) => match[1])

    expect(prefixes.length).toBeGreaterThan(0)

    expect(prefixes.some((prefix) => 'BE_MCP_URL'.startsWith(prefix))).toBe(true)
  })
})
