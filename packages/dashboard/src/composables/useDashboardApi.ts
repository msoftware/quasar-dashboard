import { inject } from 'vue'
import type { DashboardApi } from '../api'
import {
  QD_API_KEY,
  QD_OPTIONS_KEY,
  DEFAULT_REFRESH_INTERVALS,
  DEFAULT_ROW_LIMIT,
  type ResolvedDashboardOptions,
} from '../keys'

/**
 * Typed REST API provided by `createQuasarDashboard()`. Works in components and in Pinia setup
 * stores (app-level injection).
 */
export function useDashboardApi(): DashboardApi {
  const api = inject(QD_API_KEY, null)
  if (!api) {
    throw new Error(
      '[@jentsch/quasar-dashboard] API not available – install the plugin with app.use(createQuasarDashboard({ baseUrl }))',
    )
  }
  return api
}

/** Resolved plugin options (falls back to defaults outside of the plugin). */
export function useDashboardOptions(): ResolvedDashboardOptions {
  return (
    inject(QD_OPTIONS_KEY, null) ?? {
      baseUrl: '',
      apiPrefix: '/api/v1',
      requestTimeoutMs: 30000,
      defaultRowLimit: DEFAULT_ROW_LIMIT,
      refreshIntervals: [...DEFAULT_REFRESH_INTERVALS],
      now: () => new Date(),
    }
  )
}
