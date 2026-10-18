import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import { toApiError, type ApiError } from '../api'
import type { QueryContext, QueryResult } from '../types/query'
import type { ChartParams, ExtraFormData } from '../types/viz'
import { getVizPlugin } from '../viz/registry'
import { buildQueryContext } from '../viz/shared/query'
import { useDashboardApi } from './useDashboardApi'

export type ChartDataStatus = 'idle' | 'loading' | 'success' | 'error'

export interface UseChartDataOptions {
  /** Run automatically on start and whenever params/extra change (default `true`). */
  auto?: boolean
}

/**
 * Loads the data of a chart configuration. A running request is aborted when the query changes
 * or the scope is disposed (FR-GEN-5).
 */
export function useChartData(
  params: MaybeRefOrGetter<ChartParams | null | undefined>,
  extra: MaybeRefOrGetter<ExtraFormData | undefined> = { filters: [] },
  opts: UseChartDataOptions = {},
) {
  const api = useDashboardApi()
  const results = shallowRef<QueryResult[]>([])
  const status = ref<ChartDataStatus>('idle')
  const error = shallowRef<ApiError | null>(null)
  let controller: AbortController | null = null

  const queryContext = computed<QueryContext | null>(() => {
    const p = toValue(params)
    const plugin = getVizPlugin(p?.viz_type)
    if (!p || !plugin) return null
    return buildQueryContext(plugin, p, toValue(extra) ?? { filters: [] })
  })

  function abort(): void {
    controller?.abort()
    controller = null
  }

  async function refresh(force = false): Promise<void> {
    const ctx = queryContext.value
    if (!ctx) return
    abort()
    const c = new AbortController()
    controller = c
    status.value = 'loading'
    error.value = null
    try {
      const res = await api.chartData.query(force ? { ...ctx, force: true } : ctx, c.signal)
      if (controller !== c) return
      results.value = res.result
      status.value = 'success'
    } catch (e) {
      const err = toApiError(e, c.signal)
      if (err.isAbort || controller !== c) return
      error.value = err
      status.value = 'error'
    } finally {
      if (controller === c) controller = null
    }
  }

  if (opts.auto ?? true) {
    watch(
      () => JSON.stringify(queryContext.value?.queries ?? null),
      () => void refresh(),
      { immediate: true },
    )
  }
  if (getCurrentScope()) onScopeDispose(abort)

  return { results, status, error, queryContext, refresh, abort }
}
