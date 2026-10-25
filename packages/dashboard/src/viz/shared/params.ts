import { clone } from '../../utils/clone'
import type { Dataset, DatasetColumn } from '../../types/domain'
import type { AdhocMetric, Metric, OrderBy, QueryFilter } from '../../types/query'
import { metricOptionName } from '../../utils/id'
import type {
  ChartParams,
  ColumnKind,
  CommonParams,
  ControlConfig,
  VizPlugin,
  VizType,
} from '../../types/viz'
import { datasourceString } from './query'
import { metricExists } from './validate'

/** Controls shared by every viz type that survive a viz type switch (FR-EX-2). */
export const TRANSFERABLE_CONTROLS = [
  'adhoc_filters',
  'granularity_sqla',
  'time_range',
  'time_grain_sqla',
  'color_scheme',
  'number_format',
  'date_format',
  'show_title',
  'show_legend',
  'legend_position',
] as const

/** Defaults of the common controls. */
export function commonDefaults(
  dataset?: Dataset | null,
  rowLimit = 10000,
): Omit<CommonParams, 'viz_type' | 'datasource'> {
  return {
    adhoc_filters: [],
    granularity_sqla: dataset?.main_dttm_col ?? null,
    time_range: 'No filter',
    time_grain_sqla: null,
    row_limit: rowLimit,
    show_title: true,
    color_scheme: 'qdDefault',
    number_format: 'SMART_NUMBER',
    date_format: 'smart_date',
    show_legend: true,
    legend_position: 'top',
  }
}

/** Fresh parameters for a viz type and dataset. */
export function initialParams(plugin: VizPlugin, dataset: Dataset | null): ChartParams {
  const defaults = plugin.defaults() as Record<string, unknown>
  const base: Record<string, unknown> = { ...defaults }
  if (dataset && 'granularity_sqla' in base && base.granularity_sqla == null) {
    base.granularity_sqla = dataset.main_dttm_col
  }
  return {
    ...base,
    viz_type: plugin.type,
    datasource: dataset ? datasourceString(dataset.id) : '',
  }
}

/** All controls of a plugin (flattened). */
export function pluginControls(plugin: VizPlugin, tab?: 'data' | 'customize'): ControlConfig[] {
  return plugin.controlPanel.filter((s) => !tab || s.tab === tab).flatMap((s) => s.controls)
}

/** Whether a dataset column is offered by a column control of the given kind. */
export function columnMatchesKind(column: DatasetColumn, kind: ColumnKind | undefined): boolean {
  switch (kind ?? 'groupby') {
    case 'groupby':
      return column.groupby
    case 'temporal':
      return column.is_dttm
    case 'numeric':
      return column.type_generic === 0
    case 'filterable':
      return column.filterable
    default:
      return true
  }
}

/** Ad-hoc metric for a column dropped on a metric control: SUM for numbers, else COUNT_DISTINCT. */
export function adhocMetricFor(column: DatasetColumn): AdhocMetric {
  const aggregate = column.type_generic === 0 ? 'SUM' : 'COUNT_DISTINCT'
  return {
    expressionType: 'SIMPLE',
    aggregate,
    column: { column_name: column.column_name },
    label: `${aggregate}(${column.column_name})`,
    hasCustomLabel: false,
    optionName: metricOptionName(),
  }
}

/** An entry of the dataset panel: a saved metric or a column. */
export type PanelEntry = { metric: string } | { column: DatasetColumn }

/**
 * Data controls an entry of the dataset panel can be added to: the keyboard alternative to drag
 * & drop, with the same rules (columns become ad-hoc metrics on metric controls).
 */
export function panelTargets(
  plugin: VizPlugin | undefined,
  params: ChartParams,
  dataset: Dataset | null,
  entry: PanelEntry,
): ControlConfig[] {
  if (!plugin) return []
  return pluginControls(plugin, 'data').filter((c) => {
    if (c.visibleWhen && !c.visibleWhen(params, { dataset })) return false
    if (c.type === 'metrics' || c.type === 'metric') return true
    if (c.type === 'columns' || c.type === 'column')
      return 'column' in entry && columnMatchesKind(entry.column, c.columnKind)
    return false
  })
}

/** New value of `control` after adding a panel entry (unchanged if it is already there). */
export function withPanelEntry(
  control: ControlConfig,
  current: unknown,
  entry: PanelEntry,
): unknown {
  if (control.type === 'metric' || control.type === 'metrics') {
    const metric: Metric = 'metric' in entry ? entry.metric : adhocMetricFor(entry.column)
    if (control.type === 'metric') return metric
    const list = asList<Metric>(current)
    return typeof metric === 'string' && list.includes(metric) ? current : [...list, metric]
  }
  if (!('column' in entry)) return current
  const name = entry.column.column_name
  if (control.type === 'column') return name
  const list = asList<string>(current)
  return list.includes(name) ? current : [...list, name]
}

const asList = <T>(v: unknown): T[] =>
  Array.isArray(v) ? (v as T[]) : v == null || v === '' ? [] : [v as T]

/** Metrics and dimensions referenced by the metric/column controls of a plugin (in panel order). */
export function collectSelections(
  plugin: VizPlugin | undefined,
  params: ChartParams,
): { metrics: Metric[]; columns: string[] } {
  const metrics: Metric[] = []
  const columns: string[] = []
  if (!plugin) return { metrics, columns }
  for (const c of pluginControls(plugin, 'data')) {
    const value = params[c.name]
    if (c.type === 'metrics' || c.type === 'metric') metrics.push(...asList<Metric>(value))
    if ((c.type === 'columns' || c.type === 'column') && c.name !== 'granularity_sqla') {
      columns.push(...asList<string>(value))
    }
  }
  const seenM = new Set<string>()
  const seenC = new Set<string>()
  return {
    metrics: metrics.filter((m) => {
      const key = typeof m === 'string' ? m : m.label
      if (seenM.has(key)) return false
      seenM.add(key)
      return true
    }),
    columns: columns.filter((c) => (seenC.has(c) ? false : (seenC.add(c), true))),
  }
}

/**
 * Switches the viz type keeping compatible controls (metrics, group-by, filters, time);
 * everything else gets the new plugin's defaults.
 */
export function transferParams(
  from: ChartParams,
  fromPlugin: VizPlugin | undefined,
  toPlugin: VizPlugin,
  dataset: Dataset | null,
): ChartParams {
  const next = initialParams(toPlugin, dataset) as Record<string, unknown>
  next.datasource = from.datasource
  // only controls the user could set in the source type: e.g. a table has no legend control, its
  // internal `show_legend: false` must not hide the legend of a bar chart
  const offered = fromPlugin ? new Set(pluginControls(fromPlugin).map((c) => c.name)) : null
  for (const key of TRANSFERABLE_CONTROLS) {
    if (offered && !offered.has(key)) continue
    // only set values: e.g. an empty time grain must not override a required default
    if (key in next && from[key] != null) next[key] = clone(from[key])
  }
  const { metrics, columns } = collectSelections(fromPlugin, from)
  let mi = 0
  let ci = 0
  const usedColumns = new Set<string>()
  for (const c of pluginControls(toPlugin, 'data')) {
    if (c.type === 'metrics' && mi < metrics.length) {
      next[c.name] = clone(metrics.slice(mi))
      mi = metrics.length
    } else if (c.type === 'metric' && mi < metrics.length) {
      next[c.name] = clone(metrics[mi])
      mi += 1
    } else if ((c.type === 'columns' || c.type === 'column') && c.name !== 'granularity_sqla') {
      const fits = columns.slice(ci).filter((name) => {
        if (usedColumns.has(name)) return false
        const col = dataset?.columns.find((x) => x.column_name === name)
        return !dataset || (col !== undefined && columnMatchesKind(col, c.columnKind))
      })
      if (fits.length === 0) continue
      if (c.type === 'columns') {
        next[c.name] = fits
        fits.forEach((f) => usedColumns.add(f))
        ci = columns.length
      } else {
        next[c.name] = fits[0]
        usedColumns.add(fits[0] as string)
        ci = columns.indexOf(fits[0] as string) + 1
      }
    }
  }
  next.viz_type = toPlugin.type as VizType
  return next as ChartParams
}

/**
 * Adapts parameters to another dataset: references to columns/metrics that do not exist there are
 * removed or reset. Returns the new params and the names of the reset controls (FR-EX-1).
 */
export function adaptParamsToDataset(
  params: ChartParams,
  plugin: VizPlugin,
  dataset: Dataset,
): { params: ChartParams; reset: string[] } {
  const next = clone(params) as Record<string, unknown>
  const defaults = plugin.defaults() as Record<string, unknown>
  const reset: string[] = []
  const hasColumn = (name: unknown) =>
    typeof name === 'string' && dataset.columns.some((c) => c.column_name === name)
  for (const c of pluginControls(plugin)) {
    const value = next[c.name]
    let ok = true
    switch (c.type) {
      case 'metrics':
        ok = asList<Metric>(value).every((m) => metricExists(dataset, m))
        break
      case 'metric':
        ok = value == null || metricExists(dataset, value as Metric)
        break
      case 'columns':
        ok = asList<string>(value).every(hasColumn)
        break
      case 'column':
      case 'granularity':
        ok = value == null || hasColumn(value)
        break
      case 'adhoc_filters':
        ok = asList<QueryFilter>(value).every((f) => hasColumn(f.col))
        break
      case 'orderby':
        // keys are columns, saved metrics or ad-hoc metrics
        ok = asList<OrderBy>(value).every(([key]) =>
          typeof key === 'string'
            ? hasColumn(key) || metricExists(dataset, key)
            : metricExists(dataset, key),
        )
        break
      default:
        break
    }
    if (!ok) {
      next[c.name] = clone(defaults[c.name] ?? null)
      reset.push(c.name)
    }
  }
  if ('granularity_sqla' in next && !hasColumn(next.granularity_sqla)) {
    next.granularity_sqla = dataset.main_dttm_col
  }
  next.datasource = datasourceString(dataset.id)
  return { params: next as ChartParams, reset }
}
