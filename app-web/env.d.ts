/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  readonly VITE_SENTRY_DSN?: string
  readonly VITE_ICP_NUMBER?: string
  readonly VITE_PSB_NUMBER?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
