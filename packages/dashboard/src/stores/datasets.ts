import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import { toApiError, type ApiError } from '../api'
import { useDashboardApi } from '../composables/useDashboardApi'
import type { ListQuery } from '../types/api'
import type { Dataset, DatasetListItem, Id } from '../types/domain'
import type { QueryFilter } from '../types/query'

/** Datasets: list (server paginated) and cached details. */
export const useDatasetStore = defineStore('qd-datasets', () => {
  const api = useDashboardApi()
  const list = shallowRef<DatasetListItem[]>([])
  const count = ref(0)
  const loading = ref(false)
  const error = shallowRef<ApiError | null>(null)
  const byId = ref(new Map<Id, Dataset>())
  const inflight = new Map<Id, Promise<Dataset>>()
  let listController: AbortController | null = null

  /** Loads a page of datasets; a newer call aborts the previous one. */
  async function fetchList(q: ListQuery = {}): Promise<void> {
    listController?.abort()
    const controller = new AbortController()
    listController = controller
    loading.value = true
    error.value = null
    try {
      const res = await api.datasets.list(q, controller.signal)
      list.value = res.result
      count.value = res.count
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

  /** Dataset with columns/metrics, cached (concurrent calls share one request). */
  async function fetchOne(id: Id, opts: { force?: boolean } = {}): Promise<Dataset> {
    const cached = byId.value.get(id)
    if (cached && !opts.force) return cached
    const running = inflight.get(id)
    if (running && !opts.force) return running
    const promise = api.datasets
      .get(id)
      .then((res) => {
        byId.value.set(id, res.result)
        return res.result
      })
      .finally(() => inflight.delete(id))
    inflight.set(id, promise)
    return promise
  }

  /** Distinct values of a column (filter UIs). */
  async function fetchColumnValues(
    id: Id,
    column: string,
    search = '',
    opts: { limit?: number; filters?: QueryFilter[]; signal?: AbortSignal } = {},
  ): Promise<Array<string | number | boolean | null>> {
    const res = await api.datasets.columnValues(
      id,
      column,
      {
        ...(search && { search }),
        limit: opts.limit ?? 100,
        ...(opts.filters && { filters: opts.filters }),
      },
      opts.signal,
    )
    return res.result
  }

  function get(id: Id | null | undefined): Dataset | null {
    return id == null ? null : (byId.value.get(id) ?? null)
  }

  return { list, count, loading, error, byId, fetchList, fetchOne, fetchColumnValues, get }
})
