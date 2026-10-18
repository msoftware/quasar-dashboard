import { clone } from '../utils/clone'
import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import { toApiError, type ApiError } from '../api'
import { useDashboardApi } from '../composables/useDashboardApi'
import type { ChartCreate, ListQuery } from '../types/api'
import type { Chart, Id } from '../types/domain'

/** Saved charts. CRUD is pessimistic (state changes after the server confirmed). */
export const useChartStore = defineStore('qd-charts', () => {
  const api = useDashboardApi()
  const list = shallowRef<Chart[]>([])
  const count = ref(0)
  const loading = ref(false)
  const error = shallowRef<ApiError | null>(null)
  const byId = ref(new Map<Id, Chart>())
  let listController: AbortController | null = null

  function remember(chart: Chart): Chart {
    byId.value.set(chart.id, chart)
    return chart
  }

  async function fetchList(q: ListQuery = {}): Promise<void> {
    listController?.abort()
    const controller = new AbortController()
    listController = controller
    loading.value = true
    error.value = null
    try {
      const res = await api.charts.list(q, controller.signal)
      list.value = res.result
      count.value = res.count
      res.result.forEach(remember)
    } catch (e) {
      const err = toApiError(e)
      if (!err.isAbort) {
        error.value = err
        throw err
      }
    } finally {
      if (listController === controller) {
        loading.value = false
        listController = null
      }
    }
  }

  async function fetchOne(id: Id, opts: { force?: boolean } = {}): Promise<Chart> {
    const cached = byId.value.get(id)
    if (cached && !opts.force) return cached
    return remember((await api.charts.get(id)).result)
  }

  async function create(payload: ChartCreate): Promise<Chart> {
    const chart = remember((await api.charts.create(payload)).result)
    list.value = [chart, ...list.value]
    count.value += 1
    return chart
  }

  async function update(id: Id, patch: Partial<ChartCreate>): Promise<Chart> {
    const chart = remember((await api.charts.update(id, patch)).result)
    list.value = list.value.map((c) => (c.id === id ? chart : c))
    return chart
  }

  async function remove(id: Id): Promise<void> {
    await api.charts.remove(id)
    byId.value.delete(id)
    const before = list.value.length
    list.value = list.value.filter((c) => c.id !== id)
    count.value -= before - list.value.length
  }

  /** Creates a copy (`sliceName` defaults to `"<name> (2)"`). */
  async function duplicate(id: Id, sliceName?: string): Promise<Chart> {
    const source = await fetchOne(id)
    return create({
      slice_name: (sliceName ?? `${source.slice_name} (2)`).slice(0, 250),
      description: source.description,
      viz_type: source.viz_type,
      datasource_id: source.datasource_id,
      datasource_type: 'table',
      params: clone(source.params),
      query_context: clone(source.query_context),
    })
  }

  return {
    list,
    count,
    loading,
    error,
    byId,
    fetchList,
    fetchOne,
    create,
    update,
    remove,
    duplicate,
  }
})
