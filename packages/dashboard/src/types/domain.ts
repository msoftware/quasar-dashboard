import type { ChartParams, VizType } from './viz'
import type { QueryContext } from './query'

/** Numeric primary key of every backend resource. */
export type Id = number

/** Generic column type, identical to Superset's `GenericDataType`: 0=NUMERIC, 1=STRING, 2=TEMPORAL, 3=BOOLEAN. */
export type GenericDataType = 0 | 1 | 2 | 3

export const GENERIC_TYPE = {
  NUMERIC: 0,
  STRING: 1,
  TEMPORAL: 2,
  BOOLEAN: 3,
} as const satisfies Record<string, GenericDataType>

/** Logical data source (connection). Read-only in the frontend. */
export interface Database {
  id: Id
  database_name: string
  backend: string
}

/** A column of a dataset. */
export interface DatasetColumn {
  id: Id
  column_name: string
  verbose_name: string | null
  /** Physical type, e.g. `VARCHAR`, `BIGINT`, `TIMESTAMP`. */
  type: string
  type_generic: GenericDataType
  is_dttm: boolean
  groupby: boolean
  filterable: boolean
  description: string | null
}

/** A saved metric of a dataset. */
export interface DatasetMetric {
  id: Id
  metric_name: string
  verbose_name: string | null
  /** Display only (no SQL is ever sent by the client). */
  expression: string
  d3format: string | null
  description: string | null
}

/** A queryable table/view with column and metric metadata (Superset: "SqlaTable"). */
export interface Dataset {
  id: Id
  table_name: string
  schema: string | null
  database: Pick<Database, 'id' | 'database_name'>
  description: string | null
  main_dttm_col: string | null
  columns: DatasetColumn[]
  metrics: DatasetMetric[]
  /** ISO timestamp */
  changed_on: string
}

/** Dataset as returned by `GET /dataset/` (without columns/metrics). */
export type DatasetListItem = Omit<Dataset, 'columns' | 'metrics'> & { column_count: number }

/** A saved visualization. */
export interface Chart {
  id: Id
  slice_name: string
  description: string | null
  viz_type: VizType
  datasource_id: Id
  datasource_type: 'table'
  params: ChartParams
  query_context: QueryContext | null
  cache_timeout: number | null
  changed_on: string
  /**
   * Increases with every change. Send it back with `PUT` to detect concurrent changes: a different
   * value is answered with 409 (optimistic locking).
   */
  version: number
  dashboards: Id[]
}

/** Position of a dashboard item in the grid (grid units). */
export interface GridLayoutItem {
  i: string
  x: number
  y: number
  w: number
  h: number
  minW?: number
  minH?: number
}

export type DashboardItem =
  | { id: string; type: 'chart'; chartId: Id; titleOverride?: string }
  | { id: string; type: 'markdown'; markdown: string; background?: 'transparent' | 'card' }

export type ChartDashboardItem = Extract<DashboardItem, { type: 'chart' }>
export type MarkdownDashboardItem = Extract<DashboardItem, { type: 'markdown' }>

/** Flat grid layout of a dashboard (replaces Superset's `position_json` string). */
export interface DashboardPosition {
  version: 1
  columns: 12 | 24
  rowHeight: number
  items: DashboardItem[]
  layout: GridLayoutItem[]
}

export type NativeFilterType =
  'filter_select' | 'filter_range' | 'filter_time' | 'filter_timegrain' | 'filter_timecolumn'

export interface NativeFilterTarget {
  datasetId: Id
  /** Omitted for `filter_time` / `filter_timegrain`. */
  column?: { name: string }
}

export interface NativeFilterControlValues {
  multiSelect?: boolean
  /** `true` = required filter. */
  enableEmptyFilter?: boolean
  defaultToFirstItem?: boolean
  searchAllOptions?: boolean
  inverseSelection?: boolean
  sortAscending?: boolean
}

/** Dashboard-wide filter. */
export interface NativeFilter {
  /** `NATIVE_FILTER-<nanoid>` */
  id: string
  name: string
  filterType: NativeFilterType
  description?: string
  targets: NativeFilterTarget[]
  controlValues: NativeFilterControlValues
  defaultDataMask: { filterState: { value: unknown } }
  cascadeParentIds: string[]
  scope: { rootPath: ['ROOT_ID']; excluded: Id[] }
}

export interface DashboardMetadata {
  /** Seconds, 0 = off. */
  refresh_frequency: number
  native_filter_configuration: NativeFilter[]
  color_scheme: string | null
  timed_refresh_immune_slices: Id[]
}

export interface Dashboard {
  id: Id
  dashboard_title: string
  slug: string | null
  description: string | null
  published: boolean
  css: string | null
  position_json: DashboardPosition
  json_metadata: DashboardMetadata
  charts: Id[]
  changed_on: string
  /** Increases with every change, see {@link Chart.version}. */
  version: number
}

/** Props of the `item-menu` slot of `QdDashboard` (own entries in a chart item's menu). */
export interface ChartItemMenuSlotProps {
  item: ChartDashboardItem
  /** `null` if the chart was deleted. */
  chart: Chart | null
  editMode: boolean
}

/** Reference to a dashboard for navigation (events of `QdDashboardList`). */
export type DashboardRef = Pick<Dashboard, 'id' | 'slug'>

/** Dashboard as returned by `GET /dashboard/` (without position/metadata). */
export type DashboardListItem = Omit<Dashboard, 'position_json' | 'json_metadata'>
