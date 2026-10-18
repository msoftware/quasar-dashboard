/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MOCK_API?: string
  readonly VITE_API_BASE_URL?: string
  /** Fixed "now" for time range previews (mock data). */
  readonly VITE_QD_NOW?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
