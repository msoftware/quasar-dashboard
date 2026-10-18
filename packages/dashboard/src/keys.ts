import type { InjectionKey, Ref } from 'vue'
import type { ExtraFormData } from './types/viz'
import type { DashboardApi } from './api'

/** Options after applying defaults. */
export interface ResolvedDashboardOptions {
  baseUrl: string
  apiPrefix: string
  requestTimeoutMs: number
  defaultRowLimit: number
  /** Seconds (0 = off is always offered in addition). */
  refreshIntervals: number[]
  /** Clock used for time range previews (should match the backend's notion of "now"). */
  now: () => Date
}

/** Typed API (provided by `createQuasarDashboard`). */
export const QD_API_KEY: InjectionKey<DashboardApi> = Symbol('qd-api')
/** Resolved plugin options. */
export const QD_OPTIONS_KEY: InjectionKey<ResolvedDashboardOptions> = Symbol('qd-options')
/** Test mode: disables ECharts animations (deterministic screenshots). */
export const QD_TEST_MODE: InjectionKey<boolean> = Symbol('qd-test-mode')

/** Default auto refresh intervals in seconds (FR-REF-1). */
export const DEFAULT_REFRESH_INTERVALS = [10, 30, 60, 300, 1800, 3600, 21600, 43200, 86400]
export const DEFAULT_ROW_LIMIT = 10000

/** Native filter overrides of the chart being rendered (viz components that query on their own). */
export const QD_VIZ_EXTRA: InjectionKey<Ref<ExtraFormData>> = Symbol('qd-viz-extra')
