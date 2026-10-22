import { DEFAULT_API_PREFIX, DEFAULT_TIMEOUT_MS } from './api/http-client'
import type { QdLocale } from './i18n'
import { DEFAULT_REFRESH_INTERVALS, DEFAULT_ROW_LIMIT, type ResolvedDashboardOptions } from './keys'

/** Options of `createQuasarDashboard()`. */
export interface QuasarDashboardOptions {
  /** e.g. `'https://api.example.com'` or `''` (same origin) */
  baseUrl: string
  /** default `'/api/v1'` */
  apiPrefix?: string
  /**
   * Own `fetch`, e.g. to add a renewable access token per request (see the developer guide,
   * chapter 3.2) or to stub requests in tests. `headers` only suits keys that never expire.
   */
  fetch?: typeof fetch
  /** Optional static headers (no auth logic). */
  headers?: Record<string, string>
  /** default 30000 */
  requestTimeoutMs?: number
  /** default 10000 */
  defaultRowLimit?: number
  /** Seconds; a configured list replaces the defaults (FR-REF-1). */
  refreshIntervals?: number[]
  /** Only used if the host has no vue-i18n instance: the plugin then installs its own. */
  locale?: QdLocale
  /** default `true` */
  registerGlobalComponents?: boolean
  /**
   * Clock for client-side time range previews, e.g. a fixed date when the backend works with a
   * fixed "now" (mock data). default `() => new Date()`
   */
  now?: () => Date
  /** Disables animations for deterministic tests/screenshots. default `false` */
  testMode?: boolean
}

/** Resolves defaults of the plugin options. */
export function resolveOptions(options: QuasarDashboardOptions): ResolvedDashboardOptions {
  const intervals = options.refreshIntervals?.filter((s) => Number.isFinite(s) && s > 0)
  return {
    baseUrl: options.baseUrl ?? '',
    apiPrefix: options.apiPrefix ?? DEFAULT_API_PREFIX,
    requestTimeoutMs: options.requestTimeoutMs ?? DEFAULT_TIMEOUT_MS,
    defaultRowLimit: options.defaultRowLimit ?? DEFAULT_ROW_LIMIT,
    refreshIntervals:
      intervals && intervals.length > 0 ? intervals : [...DEFAULT_REFRESH_INTERVALS],
    now: options.now ?? (() => new Date()),
  }
}
