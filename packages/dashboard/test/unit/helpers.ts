import { createApp, type App } from 'vue'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createApiClient, createDashboardApi, type DashboardApi } from '../../src/api'
import { QD_API_KEY, QD_OPTIONS_KEY } from '../../src/keys'
import { resolveOptions } from '../../src/options'

export const BASE_URL = 'http://api.test'

/** Vue app + Pinia + provided API, as installed by the plugin (node tests, no DOM). */
export function createTestContext(overrides: { refreshIntervals?: number[] } = {}): {
  app: App
  pinia: Pinia
  api: DashboardApi
} {
  const app = createApp({ render: () => null })
  const pinia = createPinia()
  app.use(pinia)
  const api = createDashboardApi(createApiClient({ baseUrl: BASE_URL }))
  app.provide(QD_API_KEY, api)
  app.provide(QD_OPTIONS_KEY, resolveOptions({ baseUrl: BASE_URL, ...overrides }))
  setActivePinia(pinia)
  return { app, pinia, api }
}

/** Resolves after pending promises/microtasks. */
export const flush = () => new Promise((r) => setTimeout(r, 0))
