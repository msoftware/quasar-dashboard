import { clone } from './clone'
import type { Chart, Dataset, Id, NativeFilter } from '../types/domain'
import type { QueryFilter, TimeGrain } from '../types/query'
import type { ExtraFormData } from '../types/viz'
import { isNoFilter } from './time-range'

/** Current value per native filter id (`filterState.value`). */
export type FilterValues = Record<string, unknown>

export type RejectReason = 'dataset_mismatch' | 'no_temporal_column' | 'no_time_axis'

export interface AppliedNativeFilter {
  filterId: string
  name: string
  filterType: NativeFilter['filterType']
  column: string | null
  value: unknown
}

export interface ChartFilterState {
  extra: ExtraFormData
  applied: AppliedNativeFilter[]
  rejected: Array<{ filterId: string; name: string; reason: RejectReason }>
  /** Required filters (in scope) without value: the chart must not be loaded. */
  missingRequired: Array<{ filterId: string; name: string }>
}

export type RangeValue = [number | null, number | null]

const asArray = (v: unknown): Array<string | number | boolean> =>
  (Array.isArray(v) ? v : v === null || v === undefined || v === '' ? [] : [v]).filter(
    (x): x is string | number | boolean => ['string', 'number', 'boolean'].includes(typeof x),
  )

/** `true` if a filter value counts as "not set". */
export function isEmptyFilterValue(
  filter: Pick<NativeFilter, 'filterType'>,
  value: unknown,
): boolean {
  switch (filter.filterType) {
    case 'filter_select':
      return asArray(value).length === 0
    case 'filter_range': {
      if (!Array.isArray(value)) return true
      const [min, max] = value as unknown[]
      return typeof min !== 'number' && typeof max !== 'number'
    }
    case 'filter_time':
      return typeof value !== 'string' || isNoFilter(value)
    default:
      return typeof value !== 'string' || value === ''
  }
}

/** Default values of all filters (`defaultDataMask.filterState.value`). */
export function defaultFilterValues(filters: NativeFilter[]): FilterValues {
  return Object.fromEntries(
    filters.map((f) => [f.id, clone(f.defaultDataMask.filterState.value ?? null)]),
  )
}

/** `true` if the chart lies in the scope of the filter. */
export function isInScope(filter: NativeFilter, chartId: Id): boolean {
  return !filter.scope.excluded.includes(chartId)
}

function hasTemporalColumn(dataset: Dataset | null): boolean {
  return Boolean(dataset && (dataset.main_dttm_col || dataset.columns.some((c) => c.is_dttm)))
}

/**
 * Query filters of a select / range filter for a column.
 * Single select → `==` (or `!=` inverted), multi select → `IN` (or `NOT IN`), range → `>=` / `<=`.
 */
export function toQueryFilters(
  filter: NativeFilter,
  column: string,
  value: unknown,
): QueryFilter[] {
  if (filter.filterType === 'filter_select') {
    const values = asArray(value)
    if (values.length === 0) return []
    const inverse = Boolean(filter.controlValues.inverseSelection)
    if (!filter.controlValues.multiSelect && values.length === 1) {
      return [{ col: column, op: inverse ? '!=' : '==', val: values[0] ?? null, isExtra: true }]
    }
    return [{ col: column, op: inverse ? 'NOT IN' : 'IN', val: values, isExtra: true }]
  }
  if (filter.filterType === 'filter_range' && Array.isArray(value)) {
    const [min, max] = value as unknown[]
    const out: QueryFilter[] = []
    if (typeof min === 'number') out.push({ col: column, op: '>=', val: min, isExtra: true })
    if (typeof max === 'number') out.push({ col: column, op: '<=', val: max, isExtra: true })
    return out
  }
  return []
}

/**
 * Computes the `ExtraFormData` of one chart from the applied native filter values.
 * A filter acts on a chart only if (a) the chart is in its scope and (b) the chart's dataset equals
 * the filter target's dataset or has a column with the same name (time filters: any temporal column).
 * A time grain acts only on charts with a time axis (`opts.usesTimeGrain`, see `usesTimeGrain`).
 */
export function buildChartFilterState(
  filters: NativeFilter[],
  values: FilterValues,
  chart: Pick<Chart, 'id' | 'datasource_id'>,
  dataset: Dataset | null,
  opts: { usesTimeGrain?: boolean } = {},
): ChartFilterState {
  const state: ChartFilterState = {
    extra: { filters: [] },
    applied: [],
    rejected: [],
    missingRequired: [],
  }
  const hasColumn = (name: string) => Boolean(dataset?.columns.some((c) => c.column_name === name))

  for (const f of filters) {
    if (!isInScope(f, chart.id)) continue
    const value = values[f.id] ?? null
    const empty = isEmptyFilterValue(f, value)
    const target = f.targets[0]
    const sameDataset = target?.datasetId === chart.datasource_id

    let applicable: boolean
    let reason: RejectReason = 'dataset_mismatch'
    let column: string | null = null
    switch (f.filterType) {
      case 'filter_select':
      case 'filter_range':
        column = target?.column?.name ?? null
        applicable = column !== null && (sameDataset ? true : hasColumn(column))
        // the column must still exist in the chart's dataset (when known)
        if (applicable && column !== null && dataset && !hasColumn(column)) applicable = false
        break
      case 'filter_timecolumn':
        column = typeof value === 'string' ? value : null
        applicable =
          (sameDataset || hasTemporalColumn(dataset)) &&
          (column === null || !dataset || hasColumn(column))
        reason = 'no_temporal_column'
        break
      default:
        applicable = sameDataset || hasTemporalColumn(dataset)
        reason = 'no_temporal_column'
        if (applicable && f.filterType === 'filter_timegrain' && opts.usesTimeGrain === false) {
          applicable = false
          reason = 'no_time_axis'
        }
    }

    if (!applicable) {
      if (!empty) state.rejected.push({ filterId: f.id, name: f.name, reason })
      continue
    }
    if (empty) {
      if (f.controlValues.enableEmptyFilter)
        state.missingRequired.push({ filterId: f.id, name: f.name })
      continue
    }

    switch (f.filterType) {
      case 'filter_select':
      case 'filter_range':
        state.extra.filters.push(...toQueryFilters(f, column ?? '', value))
        break
      case 'filter_time':
        state.extra.time_range = String(value)
        break
      case 'filter_timegrain':
        state.extra.time_grain = value as TimeGrain
        break
      case 'filter_timecolumn':
        state.extra.granularity = String(value)
        break
    }
    state.applied.push({ filterId: f.id, name: f.name, filterType: f.filterType, column, value })
  }
  return state
}

/**
 * Whether `parent` may restrict the values of `child`: another value filter whose column exists in
 * the child's dataset. The values endpoint rejects unknown filter columns (422), so a parent on a
 * dataset without that column would leave the child's value list empty. Without the child's
 * dataset (not loaded yet) only parents on the same dataset qualify.
 */
export function canCascadeFrom(
  parent: NativeFilter,
  child: NativeFilter,
  childDataset: Dataset | null | undefined,
): boolean {
  const column = parent.targets[0]?.column?.name
  if (parent.id === child.id || parent.filterType !== 'filter_select' || !column) return false
  const childDatasetId = child.targets[0]?.datasetId
  if (childDataset && childDataset.id === childDatasetId) {
    return childDataset.columns.some((c) => c.column_name === column)
  }
  return parent.targets[0]?.datasetId === childDatasetId
}

/**
 * Filters of the parent filters (cascading): the values query of a child filter is restricted by
 * the current values of its parents. With the child's dataset, parents whose column it lacks are
 * skipped (configurations saved before the dialog checked this).
 */
export function cascadeFilters(
  filter: NativeFilter,
  all: NativeFilter[],
  values: FilterValues,
  childDataset?: Dataset | null,
): QueryFilter[] {
  const out: QueryFilter[] = []
  for (const parentId of filter.cascadeParentIds) {
    const parent = all.find((p) => p.id === parentId)
    const column = parent?.targets[0]?.column?.name
    if (!parent || !column) continue
    if (childDataset && !childDataset.columns.some((c) => c.column_name === column)) continue
    out.push(
      ...toQueryFilters(parent, column, values[parent.id]).map(({ isExtra: _x, ...rest }) => rest),
    )
  }
  return out
}
