import type { Dataset } from '../../types/domain'
import type {
  Metric,
  OrderBy,
  QueryContext,
  QueryFilter,
  QueryObject,
  ResultType,
} from '../../types/query'
import { metricLabel } from '../../types/query'
import type { ChartParams, CommonParams, ExtraFormData, VizPlugin } from '../../types/viz'

/** `"1__table"` → `1` */
export function datasourceId(params: Pick<ChartParams, 'datasource'>): number | null {
  const id = Number(String(params.datasource ?? '').split('__')[0])
  return Number.isInteger(id) && id > 0 ? id : null
}

export const datasourceString = (id: number) => `${id}__table`

/** Ad-hoc filters of the chart combined (AND) with native dashboard filters. */
export function mergeFilters(params: Partial<CommonParams>, extra: ExtraFormData): QueryFilter[] {
  const own = (params.adhoc_filters ?? []).filter((f) => f.col && f.op)
  return [
    ...own.map(({ isExtra: _x, ...f }) => f),
    ...extra.filters.map((f) => ({ ...f, isExtra: true })),
  ]
}

/**
 * Common part of every query: filters, time column, time range and time grain, with the
 * dashboard's `ExtraFormData` taking precedence.
 */
export function baseQuery(
  params: Partial<CommonParams>,
  extra: ExtraFormData,
  opts: { timeGrain?: boolean } = {},
): Pick<QueryObject, 'filters' | 'granularity' | 'time_range' | 'time_grain'> {
  return {
    filters: mergeFilters(params, extra),
    granularity: extra.granularity ?? params.granularity_sqla ?? null,
    time_range: extra.time_range ?? params.time_range ?? 'No filter',
    time_grain:
      opts.timeGrain === false ? null : (extra.time_grain ?? params.time_grain_sqla ?? null),
  }
}

export function compact<T>(items: Array<T | null | undefined>): T[] {
  return items.filter((x): x is T => x !== null && x !== undefined && x !== '')
}

/** Object type without `undefined` values (optional keys stay optional). */
export type Cleaned<T> = { [K in keyof T as undefined extends T[K] ? never : K]: T[K] } & {
  [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<T[K], undefined>
}

/** Removes `undefined` values (keeps `QueryObject`s comparable and snapshots clean). */
export function clean<T extends object>(obj: T): Cleaned<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Cleaned<T>
}

export function orderByOrUndefined(orderby: OrderBy[] | undefined): OrderBy[] | undefined {
  const valid = (orderby ?? []).filter(([key]) =>
    typeof key === 'string' ? key !== '' : Boolean(key),
  )
  return valid.length > 0 ? valid : undefined
}

/** Builds the full `QueryContext` for a chart. */
export function buildQueryContext(
  plugin: VizPlugin,
  params: ChartParams,
  extra: ExtraFormData = { filters: [] },
  opts: { resultType?: ResultType; force?: boolean } = {},
): QueryContext {
  const id = datasourceId(params)
  return {
    datasource: { id: id ?? 0, type: 'table' },
    queries: plugin.buildQuery(params, extra),
    result_format: 'json',
    result_type: opts.resultType ?? 'full',
    ...(opts.force && { force: true }),
    form_data: params,
  }
}

/**
 * Whether a time grain changes the chart's result. Both backends bucket only the first temporal
 * column in `columns` of an aggregate query, so a chart without a time axis ignores the grain.
 * Without the dataset (not loaded yet) the grain counts as used.
 */
export function usesTimeGrain(
  plugin: VizPlugin,
  params: ChartParams,
  dataset: Dataset | null | undefined,
): boolean {
  if (!dataset) return true
  const temporal = (c: string) =>
    dataset.columns.find((x) => x.column_name === c)?.type_generic === 2
  try {
    return plugin
      .buildQuery(params, { filters: [], time_grain: 'P1D' })
      .some((q) => q.time_grain && q.metrics !== null && q.columns.some(temporal))
  } catch {
    return true
  }
}

/** All metric labels used by a list of metrics. */
export const labels = (metrics: Metric[]) => metrics.map(metricLabel)

/** `true` if the column is temporal in the dataset. */
export function isTemporal(
  dataset: Dataset | null | undefined,
  column: string | null | undefined,
): boolean {
  if (!column || !dataset) return false
  return Boolean(dataset.columns.find((c) => c.column_name === column)?.is_dttm)
}
