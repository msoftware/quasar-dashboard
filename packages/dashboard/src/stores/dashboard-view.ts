import { clone } from '../utils/clone'
import { defineStore, getActivePinia } from 'pinia'
import { computed, reactive, ref, shallowRef } from 'vue'
import { toApiError, type ApiError } from '../api'
import { useDashboardApi } from '../composables/useDashboardApi'
import type { DashboardCreate } from '../types/api'
import type {
  Chart,
  ChartDashboardItem,
  Dashboard,
  DashboardItem,
  DashboardMetadata,
  DashboardPosition,
  Dataset,
  GridLayoutItem,
  Id,
  NativeFilter,
} from '../types/domain'
import type { QueryContext, QueryResult, ResultType } from '../types/query'
import type { ChartParams } from '../types/viz'
import {
  bottomY,
  defaultSize,
  History,
  layoutKey,
  MIN_H,
  MIN_W,
  normalizePosition,
  nudgeItem,
} from '../utils/grid'
import { itemId as newItemId } from '../utils/id'
import {
  buildChartFilterState,
  cascadeFilters,
  defaultFilterValues,
  isEmptyFilterValue,
  type ChartFilterState,
  type FilterValues,
} from '../utils/native-filters'
import { getVizPlugin } from '../viz/registry'
import { buildQueryContext, usesTimeGrain } from '../viz/shared/query'
import { useChartStore } from './charts'
import { useDatasetStore } from './datasets'

export type ChartItemStatus =
  'idle' | 'queued' | 'loading' | 'success' | 'error' | 'blocked' | 'missing'

export interface ChartItemState {
  status: ChartItemStatus
  results: QueryResult[]
  error: ApiError | null
  /** ISO timestamp of the last successful query. */
  lastQueried: string | null
  /** Whether the item has been in the viewport (lazy loading). */
  visible: boolean
}

/** Editable dashboard properties (FR-DB-4). */
export type DashboardProperties = Pick<
  Dashboard,
  'dashboard_title' | 'slug' | 'description' | 'published' | 'css'
>

export const MAX_PARALLEL_REQUESTS = 6
const HISTORY_LIMIT = 50

const json = (v: unknown) => JSON.stringify(v ?? null)

function createDashboardViewStore(key: string) {
  return defineStore(`qd-dashboard-view-${key}`, () => {
    const api = useDashboardApi()
    const chartStore = useChartStore()
    const datasetStore = useDatasetStore()

    const dashboard = shallowRef<Dashboard | null>(null)
    const loading = ref(false)
    const loadError = shallowRef<ApiError | null>(null)
    const charts = ref(new Map<Id, Chart>())

    // ---- edit mode ---------------------------------------------------------------------------
    const editMode = ref(false)
    const draftPosition = ref<DashboardPosition | null>(null)
    /** Saved layout as the grid shows it (compacted): the reference for unsaved changes. */
    const baselinePosition = ref<DashboardPosition | null>(null)
    const draftMetadata = ref<DashboardMetadata | null>(null)
    const draftProperties = ref<DashboardProperties | null>(null)
    const history = reactive(new History<DashboardPosition>(HISTORY_LIMIT))
    const saving = ref(false)

    // ---- filters -------------------------------------------------------------------------------
    const filterDraft = ref<FilterValues>({})
    const filterApplied = ref<FilterValues>({})

    // ---- chart loading ---------------------------------------------------------------------------
    const chartStates = reactive<Record<string, ChartItemState>>({})
    const refreshInterval = ref(0)
    const lastRefreshed = ref<Date | null>(null)
    const controllers = new Map<string, AbortController>()
    const queue: Array<{ itemId: string; force: boolean; resolve: () => void }> = []
    let running = 0

    const savedPosition = computed(() =>
      dashboard.value ? normalizePosition(dashboard.value.position_json, () => {}) : null,
    )
    const position = computed<DashboardPosition | null>(() =>
      editMode.value && draftPosition.value ? draftPosition.value : savedPosition.value,
    )
    const metadata = computed<DashboardMetadata | null>(() =>
      editMode.value && draftMetadata.value
        ? draftMetadata.value
        : (dashboard.value?.json_metadata ?? null),
    )
    const properties = computed<DashboardProperties | null>(() => {
      if (editMode.value && draftProperties.value) return draftProperties.value
      const d = dashboard.value
      return d
        ? {
            dashboard_title: d.dashboard_title,
            slug: d.slug,
            description: d.description,
            published: d.published,
            css: d.css,
          }
        : null
    })
    const nativeFilters = computed<NativeFilter[]>(
      () => metadata.value?.native_filter_configuration ?? [],
    )
    const items = computed<DashboardItem[]>(() => position.value?.items ?? [])
    const chartItems = computed(() =>
      items.value.filter((i): i is ChartDashboardItem => i.type === 'chart'),
    )

    const dirty = computed(() => {
      if (!editMode.value || !dashboard.value) return false
      return (
        json(draftPosition.value) !== json(baselinePosition.value ?? savedPosition.value) ||
        json(draftMetadata.value) !== json(dashboard.value.json_metadata) ||
        json(draftProperties.value) !==
          json({
            dashboard_title: dashboard.value.dashboard_title,
            slug: dashboard.value.slug,
            description: dashboard.value.description,
            published: dashboard.value.published,
            css: dashboard.value.css,
          })
      )
    })
    const canUndo = computed(() => editMode.value && history.canUndo)
    const canRedo = computed(() => editMode.value && history.canRedo)
    const filtersPending = computed(() => json(filterDraft.value) !== json(filterApplied.value))

    function itemState(itemId: string): ChartItemState {
      return (chartStates[itemId] ??= {
        status: 'idle',
        results: [],
        error: null,
        lastQueried: null,
        visible: false,
      })
    }

    function chartOf(itemId: string): Chart | null {
      const item = items.value.find((i) => i.id === itemId)
      return item?.type === 'chart' ? (charts.value.get(item.chartId) ?? null) : null
    }

    function datasetOf(chart: Chart | null): Dataset | null {
      return chart ? datasetStore.get(chart.datasource_id) : null
    }

    /** Native filter effect on one chart item (scope, dataset matching, required filters). */
    function filterStateOf(
      itemId: string,
      values: FilterValues = filterApplied.value,
    ): ChartFilterState {
      const chart = chartOf(itemId)
      if (!chart) return { extra: { filters: [] }, applied: [], rejected: [], missingRequired: [] }
      const dataset = datasetOf(chart)
      const plugin = getVizPlugin(chart.viz_type)
      return buildChartFilterState(nativeFilters.value, values, chart, dataset, {
        usesTimeGrain: plugin ? usesTimeGrain(plugin, effectiveParams(chart), dataset) : true,
      })
    }

    /** Chart params with the dashboard color scheme override (FR-DB-4). */
    function effectiveParams(chart: Chart): ChartParams {
      const scheme = metadata.value?.color_scheme
      return scheme ? { ...chart.params, color_scheme: scheme } : chart.params
    }

    /** The current query context of an item (including active native filters). */
    function queryContextFor(
      itemId: string,
      opts: { force?: boolean; resultType?: ResultType } = {},
    ): QueryContext | null {
      const chart = chartOf(itemId)
      const plugin = getVizPlugin(chart?.viz_type)
      if (!chart || !plugin) return null
      return buildQueryContext(plugin, effectiveParams(chart), filterStateOf(itemId).extra, opts)
    }

    // ---- loading -------------------------------------------------------------------------------

    /** Loads dashboard, its charts and their datasets. `initialFilters` restores a URL state. */
    async function load(
      idOrSlug: Id | string,
      opts: { initialFilters?: FilterValues } = {},
    ): Promise<void> {
      loading.value = true
      loadError.value = null
      abortAll()
      // The store can outlive a load (other dashboard id, a host holding the store): start from scratch, so the items of a
      // previous visit unmount and register for lazy loading again once the dashboard is published.
      discardEdit()
      dashboard.value = null
      for (const k of Object.keys(chartStates)) delete chartStates[k]
      try {
        // dashboard and its charts are independent requests (NFR-4: fewer sequential round trips)
        const [dRes, chartsRes] = await Promise.all([
          api.dashboards.get(idOrSlug),
          api.dashboards.charts(idOrSlug),
        ])
        const d = dRes.result
        const normalized = normalizePosition(d.position_json)
        const list = chartsRes.result
        charts.value = new Map(list.map((c) => [c.id, c]))
        list.forEach((c) => chartStore.byId.set(c.id, c))
        await Promise.all(
          [...new Set(list.map((c) => c.datasource_id))].map((id) =>
            datasetStore.fetchOne(id).catch(() => null),
          ),
        )
        refreshInterval.value = d.json_metadata.refresh_frequency ?? 0
        const defaults = defaultFilterValues(d.json_metadata.native_filter_configuration)
        const initial = { ...defaults, ...(opts.initialFilters ?? {}) }
        filterDraft.value = clone(initial)
        filterApplied.value = clone(initial)
        for (const item of normalized.items) {
          const state = itemState(item.id)
          if (item.type === 'chart' && !charts.value.has(item.chartId)) state.status = 'missing'
        }
        await applyDefaultFirstItems(d.json_metadata.native_filter_configuration)
        // published last: items render (and start loading) only once charts, datasets and filters are ready
        dashboard.value = { ...d, position_json: normalized }
      } catch (e) {
        loadError.value = toApiError(e)
        throw loadError.value
      } finally {
        loading.value = false
      }
    }

    /** `defaultToFirstItem`: select filters without default get the first available value. */
    async function applyDefaultFirstItems(
      filters: NativeFilter[] = nativeFilters.value,
    ): Promise<void> {
      for (const f of filters) {
        const column = f.targets[0]?.column?.name
        const datasetId = f.targets[0]?.datasetId
        if (
          f.filterType !== 'filter_select' ||
          !f.controlValues.defaultToFirstItem ||
          !column ||
          !datasetId
        )
          continue
        if (!isEmptyFilterValue(f, filterApplied.value[f.id])) continue
        try {
          const values = await datasetStore.fetchColumnValues(datasetId, column, '', {
            limit: 1,
            filters: cascadeFilters(f, filters, filterApplied.value, datasetStore.get(datasetId)),
          })
          const first = values[0]
          if (first !== undefined && first !== null) {
            const value = f.controlValues.multiSelect ? [first] : first
            filterDraft.value = { ...filterDraft.value, [f.id]: value }
            filterApplied.value = { ...filterApplied.value, [f.id]: value }
          }
        } catch {
          // keep empty
        }
      }
    }

    function pump(): void {
      while (running < MAX_PARALLEL_REQUESTS && queue.length > 0) {
        const job = queue.shift()
        if (!job) break
        running += 1
        void execute(job.itemId, job.force).finally(() => {
          running -= 1
          job.resolve()
          pump()
        })
      }
    }

    async function execute(itemId: string, force: boolean): Promise<void> {
      const state = itemState(itemId)
      const chart = chartOf(itemId)
      if (!chart) {
        state.status = 'missing'
        return
      }
      const fs = filterStateOf(itemId)
      if (fs.missingRequired.length > 0) {
        state.status = 'blocked'
        return
      }
      const context = queryContextFor(itemId, { force })
      if (!context) {
        // only for an unregistered viz type; the renderer explains it (`qd.errors.unknownVizType`)
        state.status = 'error'
        state.error = null
        return
      }
      controllers.get(itemId)?.abort()
      const controller = new AbortController()
      controllers.set(itemId, controller)
      state.status = 'loading'
      state.error = null
      try {
        const res = await api.chartData.query(context, controller.signal)
        if (controllers.get(itemId) !== controller) return
        state.results = res.result
        state.status = 'success'
        state.lastQueried = new Date().toISOString()
      } catch (e) {
        const err = toApiError(e, controller.signal)
        if (err.isAbort || controllers.get(itemId) !== controller) return
        state.error = err
        state.status = 'error'
      } finally {
        if (controllers.get(itemId) === controller) controllers.delete(itemId)
      }
    }

    /** Queues a chart query (max. 6 in parallel). Resolves when the query finished. */
    function refreshChart(itemId: string, opts: { force?: boolean } = {}): Promise<void> {
      const state = itemState(itemId)
      const existing = queue.findIndex((j) => j.itemId === itemId)
      if (existing >= 0) queue.splice(existing, 1)[0]?.resolve()
      if (state.status !== 'loading') state.status = 'queued'
      return new Promise<void>((resolve) => {
        queue.push({ itemId, force: opts.force ?? false, resolve })
        pump()
      })
    }

    /** Lazy loading: called when an item enters the viewport (IntersectionObserver). */
    function requestChart(itemId: string): Promise<void> {
      const state = itemState(itemId)
      state.visible = true
      if (state.status === 'idle') return refreshChart(itemId)
      return Promise.resolve()
    }

    /**
     * Reloads all (visible) charts. `respectImmune` skips `timed_refresh_immune_slices` (auto refresh).
     * Resolves after all queries finished.
     */
    async function refreshAll(
      opts: { force?: boolean; respectImmune?: boolean; includeHidden?: boolean } = {},
    ): Promise<void> {
      const immune = new Set(
        opts.respectImmune ? (metadata.value?.timed_refresh_immune_slices ?? []) : [],
      )
      const jobs = chartItems.value
        .filter((i) => !immune.has(i.chartId))
        .filter((i) => opts.includeHidden || itemState(i.id).visible)
        .map((i) => refreshChart(i.id, { force: opts.force ?? false }))
      await Promise.all(jobs)
      lastRefreshed.value = new Date()
    }

    function abortAll(): void {
      for (const job of queue.splice(0)) job.resolve()
      for (const c of controllers.values()) c.abort()
      controllers.clear()
    }

    // ---- filters ---------------------------------------------------------------------------------

    function setFilterDraft(filterId: string, value: unknown): void {
      filterDraft.value = { ...filterDraft.value, [filterId]: value }
    }

    /** Applies the collected filter changes and reloads the affected charts (FR-NF-3). */
    async function applyFilters(): Promise<void> {
      const before = Object.fromEntries(
        chartItems.value.map((i) => [i.id, json(filterStateOf(i.id).extra)]),
      )
      filterApplied.value = clone(filterDraft.value)
      const jobs: Promise<void>[] = []
      for (const item of chartItems.value) {
        const state = itemState(item.id)
        const changed = before[item.id] !== json(filterStateOf(item.id).extra)
        const unblocked =
          state.status === 'blocked' && filterStateOf(item.id).missingRequired.length === 0
        if ((changed || unblocked) && state.visible) jobs.push(refreshChart(item.id))
        else if (changed) state.status = 'idle'
      }
      await Promise.all(jobs)
    }

    /** Restores the default values of all filters and applies them. */
    async function resetFilters(): Promise<void> {
      filterDraft.value = defaultFilterValues(nativeFilters.value)
      await applyFilters()
    }

    /** Stores the native filter configuration (`PUT /dashboard/{id}/filters`). */
    async function saveFilters(filters: NativeFilter[]): Promise<void> {
      if (!dashboard.value) return
      const updated = (
        await api.dashboards.updateFilters(dashboard.value.id, filters, dashboard.value.version)
      ).result
      // keep the new version: a later "Save" of the edit mode is based on it
      dashboard.value = {
        ...dashboard.value,
        json_metadata: updated.json_metadata,
        changed_on: updated.changed_on,
        version: updated.version,
      }
      if (draftMetadata.value)
        draftMetadata.value = {
          ...draftMetadata.value,
          native_filter_configuration: clone(filters),
        }
      const defaults = defaultFilterValues(filters)
      const keep = (values: FilterValues) =>
        Object.fromEntries(
          filters.map((f) => [f.id, f.id in values ? values[f.id] : defaults[f.id]]),
        )
      filterDraft.value = keep(filterDraft.value)
      filterApplied.value = keep(filterApplied.value)
      await applyDefaultFirstItems()
      await refreshAll()
    }

    // ---- edit mode ---------------------------------------------------------------------------------

    function enterEdit(): void {
      if (!dashboard.value) return
      draftPosition.value = clone(savedPosition.value)
      baselinePosition.value = clone(savedPosition.value)
      draftMetadata.value = clone(dashboard.value.json_metadata)
      draftProperties.value = clone(properties.value)
      history.clear()
      editMode.value = true
    }

    function discardEdit(): void {
      editMode.value = false
      draftPosition.value = null
      baselinePosition.value = null
      draftMetadata.value = null
      draftProperties.value = null
      history.clear()
      // items added during editing may have no state yet; removed items keep theirs harmlessly
    }

    function mutate(fn: (p: DashboardPosition) => void): void {
      if (!editMode.value || !draftPosition.value) return
      const before = clone(draftPosition.value)
      const next = clone(draftPosition.value)
      fn(next)
      if (json(next) === json(before)) return
      history.push(before)
      draftPosition.value = next
    }

    /** A drop near the right edge keeps the new item inside the grid. */
    const dropX = (at: { x: number } | undefined, w: number, columns: number) =>
      Math.max(0, Math.min(at?.x ?? 0, columns - w))

    function uniqueItemId(base: string): string {
      const ids = new Set(items.value.map((i) => i.id))
      return ids.has(base) ? newItemId(base) : base
    }

    /** Adds a chart item (at the bottom or at a grid position, e.g. after drag & drop). */
    async function addChart(chartId: Id, at?: { x: number; y: number }): Promise<string | null> {
      if (!editMode.value) return null
      const chart = charts.value.get(chartId) ?? (await chartStore.fetchOne(chartId))
      charts.value.set(chart.id, chart)
      await datasetStore.fetchOne(chart.datasource_id).catch(() => null)
      const id = uniqueItemId(`chart-${chartId}`)
      const size = defaultSize('chart', chart.viz_type)
      mutate((p) => {
        p.items.push({ id, type: 'chart', chartId })
        p.layout.push({
          i: id,
          x: dropX(at, size.w, p.columns),
          y: at?.y ?? bottomY(p.layout),
          ...size,
          minW: MIN_W,
          minH: MIN_H,
        })
      })
      itemState(id)
      return id
    }

    function addMarkdown(markdown: string, at?: { x: number; y: number }): string | null {
      if (!editMode.value) return null
      const id = uniqueItemId(newItemId('markdown'))
      const size = defaultSize('markdown')
      mutate((p) => {
        p.items.push({ id, type: 'markdown', markdown, background: 'card' })
        p.layout.push({
          i: id,
          x: dropX(at, size.w, p.columns),
          y: at?.y ?? bottomY(p.layout),
          ...size,
          minW: MIN_W,
          minH: MIN_H,
        })
      })
      return id
    }

    function removeItem(itemId: string): void {
      mutate((p) => {
        p.items = p.items.filter((i) => i.id !== itemId)
        p.layout = p.layout.filter((l) => l.i !== itemId)
      })
    }

    /** Updates title override / markdown / background of an item. */
    function updateItem(
      itemId: string,
      patch: Partial<{
        titleOverride: string
        markdown: string
        background: 'transparent' | 'card'
      }>,
    ): void {
      mutate((p) => {
        p.items = p.items.map((i) => {
          if (i.id !== itemId) return i
          if (i.type === 'chart') {
            const next: DashboardItem = { ...i }
            if (patch.titleOverride !== undefined) {
              if (patch.titleOverride.trim()) next.titleOverride = patch.titleOverride.trim()
              else delete next.titleOverride
            }
            return next
          }
          return {
            ...i,
            ...(patch.markdown !== undefined && { markdown: patch.markdown }),
            ...(patch.background !== undefined && { background: patch.background }),
          }
        })
      })
    }

    /**
     * New geometry from the grid (drag/resize). Only real changes create a history entry;
     * `record: false` (the grid compacted a layout it was given) updates the draft without one.
     */
    function updateLayout(layout: GridLayoutItem[], opts: { record?: boolean } = {}): void {
      if (!draftPosition.value || layoutKey(layout) === layoutKey(draftPosition.value.layout))
        return
      const apply = (p: DashboardPosition) => {
        const byId = new Map(layout.map((l) => [l.i, l]))
        p.layout = p.layout.map((l) => {
          const n = byId.get(l.i)
          return n ? { ...l, x: n.x, y: n.y, w: n.w, h: n.h } : l
        })
      }
      if (opts.record !== false) {
        mutate(apply)
        return
      }
      if (!editMode.value) return
      const next = clone(draftPosition.value)
      apply(next)
      // compacting the untouched layout is no change of its own (no "unsaved changes" prompt)
      if (json(draftPosition.value) === json(baselinePosition.value))
        baselinePosition.value = clone(next)
      draftPosition.value = next
    }

    /** Keyboard move/resize (a11y). */
    function nudge(
      itemId: string,
      delta: { dx?: number; dy?: number; dw?: number; dh?: number },
    ): void {
      if (!draftPosition.value) return
      updateLayout(
        nudgeItem(draftPosition.value.layout, itemId, delta, draftPosition.value.columns),
      )
    }

    function undo(): void {
      if (!draftPosition.value) return
      const prev = history.undo(clone(draftPosition.value))
      if (prev) draftPosition.value = prev
    }

    function redo(): void {
      if (!draftPosition.value) return
      const next = history.redo(clone(draftPosition.value))
      if (next) draftPosition.value = next
    }

    function updateProperties(patch: Partial<DashboardProperties>): void {
      if (!draftProperties.value) return
      draftProperties.value = { ...draftProperties.value, ...patch }
    }

    function updateMetadata(patch: Partial<DashboardMetadata>): void {
      if (!draftMetadata.value) return
      draftMetadata.value = { ...draftMetadata.value, ...patch }
    }

    /** Saves layout, metadata and properties (`PUT /dashboard/{id}`) and leaves edit mode. */
    async function save(): Promise<Dashboard | null> {
      if (
        !dashboard.value ||
        !draftPosition.value ||
        !draftMetadata.value ||
        !draftProperties.value
      )
        return null
      saving.value = true
      try {
        const body: Partial<DashboardCreate> = {
          ...draftProperties.value,
          position_json: draftPosition.value,
          json_metadata: draftMetadata.value,
          // optimistic locking: 409 instead of silently overwriting someone else's changes
          version: dashboard.value.version,
        }
        const saved = (await api.dashboards.update(dashboard.value.id, body)).result
        dashboard.value = { ...saved, position_json: normalizePosition(saved.position_json) }
        refreshInterval.value = saved.json_metadata.refresh_frequency
        discardEdit()
        return saved
      } finally {
        saving.value = false
      }
    }

    function dispose(): void {
      abortAll()
    }

    return {
      // state
      dashboard,
      loading,
      loadError,
      charts,
      editMode,
      draftPosition,
      draftMetadata,
      draftProperties,
      saving,
      filterDraft,
      filterApplied,
      chartStates,
      refreshInterval,
      lastRefreshed,
      // getters
      position,
      metadata,
      properties,
      nativeFilters,
      items,
      chartItems,
      dirty,
      canUndo,
      canRedo,
      filtersPending,
      // helpers
      itemState,
      chartOf,
      datasetOf,
      filterStateOf,
      effectiveParams,
      queryContextFor,
      // actions
      load,
      refreshChart,
      requestChart,
      refreshAll,
      abortAll,
      setFilterDraft,
      applyFilters,
      resetFilters,
      saveFilters,
      enterEdit,
      discardEdit,
      addChart,
      addMarkdown,
      removeItem,
      updateItem,
      updateLayout,
      nudge,
      undo,
      redo,
      updateProperties,
      updateMetadata,
      save,
      dispose,
    }
  })
}

type DashboardViewStoreDefinition = ReturnType<typeof createDashboardViewStore>
const definitions = new Map<string, DashboardViewStoreDefinition>()

/**
 * Store factory: one store per dashboard (`qd-dashboard-view-<key>`), so several dashboards can be
 * shown at the same time.
 */
export function useDashboardViewStore(key: Id | string) {
  const k = String(key)
  let def = definitions.get(k)
  if (!def) {
    def = createDashboardViewStore(k)
    definitions.set(k, def)
  }
  return def()
}

export type DashboardViewStore = ReturnType<typeof useDashboardViewStore>

/** Mounted components per store key (`retain` / `release`). */
const users = new Map<string, number>()

/**
 * Store of a mounted dashboard component. `releaseDashboardViewStore` after the last user disposes
 * it, so the results of visited dashboards do not stay in memory for the whole session.
 */
export function retainDashboardViewStore(key: Id | string): DashboardViewStore {
  const k = String(key)
  users.set(k, (users.get(k) ?? 0) + 1)
  return useDashboardViewStore(k)
}

/** Counterpart of `retainDashboardViewStore`: aborts requests and frees the store's state. */
export function releaseDashboardViewStore(key: Id | string): void {
  const k = String(key)
  const n = (users.get(k) ?? 1) - 1
  if (n > 0) {
    users.set(k, n)
    return
  }
  users.delete(k)
  const def = definitions.get(k)
  if (!def) return
  const store = def()
  store.dispose()
  store.$dispose()
  const pinia = getActivePinia()
  if (pinia) delete pinia.state.value[store.$id]
  definitions.delete(k)
}
