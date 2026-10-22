import { clone } from '../utils/clone'
import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import { toApiError, type ApiError } from '../api'
import { useDashboardApi } from '../composables/useDashboardApi'
import type { DashboardCreate, ListQuery } from '../types/api'
import type { Dashboard, DashboardListItem, Id, NativeFilter } from '../types/domain'

function toListItem(d: Dashboard): DashboardListItem {
  const { position_json: _p, json_metadata: _m, ...rest } = d
  return rest
}

/**
 * Dashboards. CRUD is pessimistic except `togglePublished`, which is optimistic and rolls back on
 * failure (FR-PER-1).
 */
export const useDashboardStore = defineStore('qd-dashboards', () => {
  const api = useDashboardApi()
  const list = shallowRef<DashboardListItem[]>([])
  const count = ref(0)
  const loading = ref(false)
  const error = shallowRef<ApiError | null>(null)
  const byId = ref(new Map<Id, Dashboard>())
  let listController: AbortController | null = null

  function remember(d: Dashboard): Dashboard {
    byId.value.set(d.id, d)
    list.value = list.value.map((x) => (x.id === d.id ? toListItem(d) : x))
    return d
  }

  async function fetchList(q: ListQuery = {}): Promise<void> {
    listController?.abort()
    const controller = new AbortController()
    listController = controller
    loading.value = true
    error.value = null
    try {
      const res = await api.dashboards.list(q, controller.signal)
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

  async function fetchOne(
    idOrSlug: Id | string,
    opts: { force?: boolean } = {},
  ): Promise<Dashboard> {
    if (typeof idOrSlug === 'number' && !opts.force) {
      const cached = byId.value.get(idOrSlug)
      if (cached) return cached
    }
    return remember((await api.dashboards.get(idOrSlug)).result)
  }

  async function create(payload: DashboardCreate): Promise<Dashboard> {
    const d = (await api.dashboards.create(payload)).result
    byId.value.set(d.id, d)
    list.value = [toListItem(d), ...list.value]
    count.value += 1
    return d
  }

  async function update(id: Id, patch: Partial<DashboardCreate>): Promise<Dashboard> {
    return remember((await api.dashboards.update(id, patch)).result)
  }

  async function updateFilters(
    id: Id,
    filters: NativeFilter[],
    version?: number,
  ): Promise<Dashboard> {
    return remember((await api.dashboards.updateFilters(id, filters, version)).result)
  }

  async function remove(id: Id): Promise<void> {
    await api.dashboards.remove(id)
    byId.value.delete(id)
    const before = list.value.length
    list.value = list.value.filter((d) => d.id !== id)
    count.value -= before - list.value.length
  }

  /** POST with copied `position_json` and `json_metadata`. */
  async function duplicate(id: Id, title: string): Promise<Dashboard> {
    const source = await fetchOne(id, { force: true })
    return create({
      dashboard_title: title.slice(0, 500),
      slug: null,
      description: source.description,
      published: false,
      css: source.css,
      position_json: clone(source.position_json),
      json_metadata: clone(source.json_metadata),
    })
  }

  /** Optimistic toggle of `published`, rolled back if the request fails. */
  async function togglePublished(id: Id): Promise<boolean> {
    const item = list.value.find((d) => d.id === id)
    const detail = byId.value.get(id)
    const current = item?.published ?? detail?.published ?? false
    const next = !current
    const apply = (value: boolean) => {
      list.value = list.value.map((d) => (d.id === id ? { ...d, published: value } : d))
      const cached = byId.value.get(id)
      if (cached) byId.value.set(id, { ...cached, published: value })
    }
    apply(next)
    try {
      remember((await api.dashboards.update(id, { published: next })).result)
      return next
    } catch (e) {
      apply(current)
      throw toApiError(e)
    }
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
    updateFilters,
    remove,
    duplicate,
    togglePublished,
  }
})
