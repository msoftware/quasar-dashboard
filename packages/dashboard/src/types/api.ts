import type { DashboardMetadata, DashboardPosition, Id } from './domain'
import type { QueryContext } from './query'
import type { ChartParams, VizType } from './viz'

/** Superset-like error body. */
export interface ApiErrorBody {
  /** Field errors (400/422) are returned as a record. */
  message: string | Record<string, string[]>
  errors?: Array<{
    message: string
    error_type: string
    level: 'error' | 'warning'
    extra?: Record<string, unknown>
  }>
}

export type ListFilterOperator = 'eq' | 'neq' | 'ct' | 'sw' | 'gt' | 'lt' | 'in'

export interface ListFilter {
  col: string
  opr: ListFilterOperator
  value: string | number | boolean | Array<string | number>
}

/** List query, sent as URL encoded JSON in the `q` parameter (never Rison). */
export interface ListQuery {
  filters?: ListFilter[]
  order_column?: string
  order_direction?: 'asc' | 'desc'
  /** 0-based */
  page?: number
  /** default 25, max 100 */
  page_size?: number
}

export const DEFAULT_PAGE_SIZE = 25
export const MAX_PAGE_SIZE = 100

export interface ListResponse<T> {
  /** Total number before pagination. */
  count: number
  ids: Id[]
  result: T[]
}

export interface SingleResponse<T> {
  id: Id
  result: T
}

export interface ColumnValuesResponse {
  result: Array<string | number | boolean | null>
  count: number
}

export interface ChartCreate {
  slice_name: string
  description?: string | null
  viz_type: VizType
  datasource_id: Id
  datasource_type: 'table'
  params: ChartParams
  query_context?: QueryContext | null
  dashboards?: Id[]
  /** `PUT` only: the version the change is based on; 409 if the chart changed meanwhile. */
  version?: number
}

export interface DashboardCreate {
  dashboard_title: string
  slug?: string | null
  description?: string | null
  published?: boolean
  css?: string | null
  position_json?: DashboardPosition
  json_metadata?: Partial<DashboardMetadata>
  /** `PUT` only: the version the change is based on; 409 if the dashboard changed meanwhile. */
  version?: number
}
