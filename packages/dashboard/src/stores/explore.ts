import { clone } from '../utils/clone'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { toApiError, type ApiError } from '../api'
import { useDashboardApi, useDashboardOptions } from '../composables/useDashboardApi'
import type { Chart, Dataset, Id } from '../types/domain'
import type { QueryContext, QueryResult } from '../types/query'
import type { ChartParams, ValidationError, VizPlugin, VizType } from '../types/viz'
import { getVizPlugin } from '../viz/registry'
import {
  adaptParamsToDataset,
  initialParams,
  pluginControls,
  transferParams,
} from '../viz/shared/params'
import { buildQueryContext, datasourceId } from '../viz/shared/query'
import { useChartStore } from './charts'
import { useDatasetStore } from './datasets'

export type RunStatus = 'idle' | 'loading' | 'success' | 'error'

export interface SaveChartOptions {
  asNew: boolean
  sliceName: string
  description?: string | null
  /** Dashboards the chart is added to (appended at the bottom). */
  dashboards?: Id[]
}

const DEFAULT_VIZ: VizType = 'table'
const stable = (v: unknown) => JSON.stringify(v ?? null)

/** State of the chart builder ("Explore light"). */
export const useExploreStore = defineStore('qd-explore', () => {
  const api = useDashboardApi()
  const options = useDashboardOptions()
  const datasets = useDatasetStore()
  const charts = useChartStore()

  const chart = shallowRef<Chart | null>(null)
  const datasetId = ref<Id | null>(null)
  const params = ref<ChartParams>({ viz_type: DEFAULT_VIZ, datasource: '' })
  /** Params at the time of the last (successful or failed) run. */
  const lastRunParams = shallowRef<ChartParams | null>(null)
  /** Params as saved (dirty detection). */
  const savedParams = shallowRef<ChartParams | null>(null)
  /** Params of a new chart right after choosing its dataset (nothing configured yet). */
  const pristineParams = shallowRef<ChartParams | null>(null)
  const sliceName = ref('')
  const savedSliceName = ref('')
  const results = shallowRef<QueryResult[]>([])
  const samples = shallowRef<QueryResult | null>(null)
  const queryText = ref<string | null>(null)
  const status = ref<RunStatus>('idle')
  const error = shallowRef<ApiError | null>(null)
  const durationMs = ref<number | null>(null)
  /** Controls reset by the last dataset change (FR-EX-1 notice). */
  const resetControls = ref<string[]>([])
  const initializing = ref(false)
  let controller: AbortController | null = null

  const dataset = computed<Dataset | null>(() => datasets.get(datasetId.value))
  const plugin = computed(() => getVizPlugin(params.value.viz_type))

  /** Names of render-only controls (tab "customize"): changing them never triggers a query. */
  const customizeControls = computed(
    () => new Set(plugin.value ? pluginControls(plugin.value, 'customize').map((c) => c.name) : []),
  )

  function dataPart(p: ChartParams | null): string {
    if (!p) return ''
    const skip = customizeControls.value
    return stable(
      Object.fromEntries(
        Object.entries(p)
          .filter(([k]) => !skip.has(k))
          .sort(([a], [b]) => a.localeCompare(b)),
      ),
    )
  }

  const errors = computed<ValidationError[]>(() =>
    plugin.value && dataset.value ? plugin.value.validate(params.value, dataset.value) : [],
  )
  const errorsByControl = computed(() => {
    const map: Record<string, ValidationError[]> = {}
    for (const e of errors.value) (map[e.control] ??= []).push(e)
    return map
  })
  const canRun = computed(() => Boolean(plugin.value && dataset.value) && errors.value.length === 0)
  /** Data controls changed since the last run → preview is outdated (FR-EX-8). */
  const stale = computed(
    () => lastRunParams.value !== null && dataPart(lastRunParams.value) !== dataPart(params.value),
  )
  /** Unsaved changes (FR-GEN-4). */
  const dirty = computed(() => {
    if (initializing.value) return false
    if (!savedParams.value) {
      // a new chart counts as changed once something beyond the dataset was configured
      if (datasetId.value === null) return false
      return (
        !pristineParams.value ||
        stable(pristineParams.value) !== stable(params.value) ||
        sliceName.value !== ''
      )
    }
    return (
      stable(savedParams.value) !== stable(params.value) || sliceName.value !== savedSliceName.value
    )
  })

  const queryContext = computed<QueryContext | null>(() =>
    plugin.value && datasetId.value ? buildQueryContext(plugin.value, params.value) : null,
  )

  function resetResults(): void {
    controller?.abort()
    controller = null
    results.value = []
    samples.value = null
    queryText.value = null
    status.value = 'idle'
    error.value = null
    durationMs.value = null
    lastRunParams.value = null
  }

  /** Default params of a new chart; the generic default row limit is configurable (`defaultRowLimit`). */
  function freshParams(p: VizPlugin, ds: Dataset | null): ChartParams {
    const fresh = initialParams(p, ds)
    if (fresh.row_limit === 10000) fresh.row_limit = options.defaultRowLimit
    return fresh
  }

  /**
   * Sequence of `init` / `changeDataset` calls: only the latest one may change the state, so a slow
   * earlier load cannot replace the chart the route now shows (and "overwrite" the wrong chart).
   */
  let loadSeq = 0

  /**
   * Initializes the builder for a saved chart or a fresh chart on a dataset. Resolves `false` when a
   * later `init` / `changeDataset` superseded this one (the state then belongs to the later call).
   */
  async function init(target: {
    chartId?: Id | null
    datasetId?: Id | null
    vizType?: VizType
  }): Promise<boolean> {
    const seq = ++loadSeq
    initializing.value = true
    resetResults()
    resetControls.value = []
    try {
      if (target.chartId) {
        const c = await charts.fetchOne(target.chartId, { force: true })
        await datasets.fetchOne(c.datasource_id)
        if (seq !== loadSeq) return false
        chart.value = c
        datasetId.value = c.datasource_id
        const p = getVizPlugin(c.viz_type)
        // fill controls missing in older saved params with defaults
        params.value = {
          ...(p ? initialParams(p, datasets.get(c.datasource_id)) : {}),
          ...clone(c.params),
        } as ChartParams
        sliceName.value = c.slice_name
      } else {
        const ds = target.datasetId ? await datasets.fetchOne(target.datasetId) : null
        if (seq !== loadSeq) return false
        chart.value = null
        datasetId.value = ds?.id ?? null
        const p = getVizPlugin(target.vizType ?? DEFAULT_VIZ)
        params.value = p ? freshParams(p, ds) : { viz_type: DEFAULT_VIZ, datasource: '' }
        sliceName.value = ''
      }
      savedParams.value = chart.value ? clone(params.value) : null
      pristineParams.value = chart.value ? null : clone(params.value)
      savedSliceName.value = sliceName.value
      return true
    } catch (e) {
      // errors of a superseded load are irrelevant
      if (seq === loadSeq) throw e
      return false
    } finally {
      if (seq === loadSeq) initializing.value = false
    }
  }

  function setControl(name: string, value: unknown): void {
    params.value = { ...params.value, [name]: value }
  }

  /** Switches the viz type keeping compatible controls (FR-EX-2). */
  function changeVizType(type: VizType): void {
    const to = getVizPlugin(type)
    if (!to || type === params.value.viz_type) return
    params.value = transferParams(params.value, plugin.value, to, dataset.value)
  }

  /** Switches the dataset, resetting incompatible controls (FR-EX-1). Returns the reset control names. */
  async function changeDataset(id: Id): Promise<string[]> {
    const seq = ++loadSeq
    let ds: Dataset
    try {
      ds = await datasets.fetchOne(id)
    } finally {
      // a superseded `init` leaves `initializing` to the latest call
      if (seq === loadSeq) initializing.value = false
    }
    if (seq !== loadSeq) return []
    datasetId.value = id
    const p = plugin.value
    if (!p) return []
    if (!params.value.datasource) {
      params.value = freshParams(p, ds)
      resetControls.value = []
      if (!chart.value) pristineParams.value = clone(params.value)
    } else {
      const adapted = adaptParamsToDataset(params.value, p, ds)
      params.value = adapted.params
      resetControls.value = adapted.reset
    }
    resetResults()
    return resetControls.value
  }

  /** Runs the query of the current params (aborts a running one). */
  async function run(opts: { force?: boolean } = {}): Promise<void> {
    if (!plugin.value || !canRun.value) return
    controller?.abort()
    const c = new AbortController()
    controller = c
    const snapshot = clone(params.value)
    const context = buildQueryContext(
      plugin.value,
      snapshot,
      { filters: [] },
      opts.force ? { force: true } : {},
    )
    status.value = 'loading'
    error.value = null
    const started = performance.now()
    try {
      const res = await api.chartData.query(context, c.signal)
      if (controller !== c) return
      results.value = res.result
      status.value = 'success'
      queryText.value = res.result.map((r) => r.query ?? '').join('\n\n')
    } catch (e) {
      const err = toApiError(e, c.signal)
      if (err.isAbort || controller !== c) return
      error.value = err
      status.value = 'error'
    } finally {
      if (controller === c) {
        durationMs.value = Math.round(performance.now() - started)
        lastRunParams.value = snapshot
        controller = null
      }
    }
  }

  /** Raw sample rows of the dataset with the chart's filters ("Samples" tab). */
  async function fetchSamples(): Promise<void> {
    if (!plugin.value || !datasetId.value) return
    const context = buildQueryContext(
      plugin.value,
      params.value,
      { filters: [] },
      { resultType: 'samples' },
    )
    const first = context.queries[0]
    const res = await api.chartData.query({
      ...context,
      queries: [
        {
          ...(first ?? { filters: [] }),
          columns: [],
          metrics: null,
          row_limit: 100,
          row_offset: 0,
          orderby: [],
        },
      ],
    })
    samples.value = res.result[0] ?? null
  }

  /** Pseudo SQL of the queries ("Query" tab, `result_type: 'query'`). */
  async function fetchQuery(): Promise<void> {
    if (!plugin.value || !datasetId.value || errors.value.length > 0) return
    const context = buildQueryContext(
      plugin.value,
      params.value,
      { filters: [] },
      { resultType: 'query' },
    )
    const res = await api.chartData.query(context)
    queryText.value = res.result.map((r) => r.query ?? '').join('\n\n')
  }

  /** Saves the chart: PUT (overwrite) or POST (save as). `query_context` is stored as well. */
  async function save(opts: SaveChartOptions): Promise<Chart> {
    const p = plugin.value
    const id = datasourceId(params.value)
    if (!p || !id) throw new Error('No dataset selected')
    const payload = {
      slice_name: opts.sliceName.trim(),
      description: opts.description ?? null,
      viz_type: params.value.viz_type,
      datasource_id: id,
      datasource_type: 'table' as const,
      params: clone(params.value),
      query_context: buildQueryContext(p, params.value),
      ...(opts.dashboards && opts.dashboards.length > 0 && { dashboards: opts.dashboards }),
    }
    const saved =
      !opts.asNew && chart.value
        ? // optimistic locking: 409 if someone else saved the chart meanwhile
          await charts.update(chart.value.id, { ...payload, version: chart.value.version })
        : await charts.create(payload)
    chart.value = saved
    sliceName.value = saved.slice_name
    savedSliceName.value = saved.slice_name
    savedParams.value = clone(params.value)
    return saved
  }

  return {
    chart,
    datasetId,
    dataset,
    params,
    lastRunParams,
    savedParams,
    sliceName,
    results,
    samples,
    queryText,
    status,
    error,
    durationMs,
    resetControls,
    plugin,
    errors,
    errorsByControl,
    canRun,
    stale,
    dirty,
    queryContext,
    customizeControls,
    init,
    setControl,
    changeVizType,
    changeDataset,
    run,
    fetchSamples,
    fetchQuery,
    save,
    resetResults,
  }
})
