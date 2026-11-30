/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly BE_HOST: string
  readonly MCP_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
