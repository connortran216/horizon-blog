/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly BE_HOST: string
  readonly BE_MCP_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
