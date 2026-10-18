import type { GenericDataType, Id } from './domain'
import type { ChartParams } from './viz'

export type AggregateFn = 'COUNT' | 'COUNT_DISTINCT' | 'SUM' | 'AVG' | 'MIN' | 'MAX'

export const AGGREGATES: readonly AggregateFn[] = [
  'COUNT',
  'COUNT_DISTINCT',
  'SUM',
  'AVG',
  'MIN',
  'MAX',
] as const

/** Ad-hoc metric built from a column and an aggregate. Only `SIMPLE` metrics are supported (no SQL). */
export interface AdhocMetric {
  expressionType: 'SIMPLE'
  aggregate: AggregateFn
  /** `null` only for `COUNT(*)`. */
  column: { column_name: string } | null
  label: string
  hasCustomLabel: boolean
  /** Stable unique id. */
  optionName: string
}

/** A saved metric (its `metric_name`) or an ad-hoc metric. */
export type Metric = string | AdhocMetric

/** Result column label of a metric. */
export const metricLabel = (m: Metric): string => (typeof m === 'string' ? m : m.label)

export type FilterOperator =
  | '=='
  | '!='
  | '>'
  | '<'
  | '>='
  | '<='
  | 'LIKE'
  | 'NOT LIKE'
  | 'ILIKE'
  | 'NOT ILIKE'
  | 'IS NULL'
  | 'IS NOT NULL'
  | 'IN'
  | 'NOT IN'
  | 'IS TRUE'
  | 'IS FALSE'
  | 'TEMPORAL_RANGE'

export type FilterValue = string | number | boolean | null | Array<string | number | boolean>

export interface QueryFilter {
  col: string
  op: FilterOperator
  val?: FilterValue
  /** Set for filters that come from native dashboard filters. */
  isExtra?: boolean
}

export type TimeGrain =
  | 'PT1S'
  | 'PT1M'
  | 'PT5M'
  | 'PT15M'
  | 'PT30M'
  | 'PT1H'
  | 'P1D'
  | 'P1W'
  | 'P1M'
  | 'P3M'
  | 'P1Y'

export const TIME_GRAINS: readonly TimeGrain[] = [
  'PT1S',
  'PT1M',
  'PT5M',
  'PT15M',
  'PT30M',
  'PT1H',
  'P1D',
  'P1W',
  'P1M',
  'P3M',
  'P1Y',
] as const

/** `[metric or column, ascending]` */
export type OrderBy = [Metric | string, boolean]

/** A semantic query. Aggregation always happens in the backend. */
export interface QueryObject {
  /** Dimensions (group-by) or raw columns. */
  columns: string[]
  /** `null` = raw rows without aggregation. */
  metrics: Metric[] | null
  filters: QueryFilter[]
  /** Temporal column `time_range` applies to. */
  granularity?: string | null
  /** `'No filter' | 'Last week' | 'A : B'` */
  time_range?: string | null
  /** Bucketing of the first temporal column in `columns`. */
  time_grain?: TimeGrain | null
  orderby?: OrderBy[]
  /** Max 50000. */
  row_limit?: number | null
  row_offset?: number
  /** Top-N series (bar/line). */
  series_limit?: number
  series_limit_metric?: Metric
  is_timeseries?: boolean
}

export type ResultFormat = 'json' | 'csv'
export type ResultType = 'full' | 'samples' | 'query'

/** Request body of `POST /api/v1/chart/data`. */
export interface QueryContext {
  datasource: { id: Id; type: 'table' }
  queries: QueryObject[]
  result_format: ResultFormat
  result_type: ResultType
  /** Bypass the cache (refresh). */
  force?: boolean
  /** Informative only. */
  form_data?: ChartParams
}

export type ResultValue = string | number | boolean | null

export interface QueryResult {
  colnames: string[]
  coltypes: GenericDataType[]
  rowcount: number
  data: Array<Record<string, ResultValue>>
  applied_filters: Array<{ column: string }>
  rejected_filters: Array<{ column: string; reason: string }>
  /** epoch ms */
  from_dttm: number | null
  /** epoch ms */
  to_dttm: number | null
  /** Pseudo SQL for display. */
  query?: string
  is_cached: boolean
  queried_dttm: string
}

export interface ChartDataResponse {
  result: QueryResult[]
}

export const MAX_ROW_LIMIT = 50000
export const ROW_LIMIT_OPTIONS = [10, 50, 100, 250, 500, 1000, 5000, 10000, 50000] as const
