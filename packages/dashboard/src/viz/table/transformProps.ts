import type { GenericDataType } from '../../types/domain'
import { metricLabel, type QueryResult, type ResultValue } from '../../types/query'
import type { ConditionalFormattingRule, TableParams } from '../../types/viz'
import {
  defaultTransformContext,
  metricDisplayName,
  metricFormat,
  type TransformContext,
} from '../shared/chart-options'

export interface TableColumn {
  name: string
  label: string
  coltype: GenericDataType
  isMetric: boolean
  align: 'left' | 'right'
  /** Number format (per metric override or chart default). */
  numberFormat: string
}

export interface TableViewModel {
  columns: TableColumn[]
  rows: Array<Record<string, ResultValue>>
  totals: Record<string, ResultValue> | null
  pageSize: number
  serverPagination: boolean
  hasMore: boolean
  conditional: ConditionalFormattingRule[]
  columnWidth: number | null
}

/** Background color of a cell according to the first matching rule. */
export function conditionalColor(
  rules: ConditionalFormattingRule[],
  column: string,
  value: ResultValue | undefined,
): string | null {
  if (typeof value !== 'number') return null
  for (const r of rules) {
    if (r.column !== column) continue
    const hit =
      r.operator === '>'
        ? value > r.value
        : r.operator === '<'
          ? value < r.value
          : r.operator === '>='
            ? value >= r.value
            : r.operator === '<='
              ? value <= r.value
              : value === r.value
    if (hit) return r.color
  }
  return null
}

export function transformTableProps(
  p: TableParams,
  results: QueryResult[],
  ctx: TransformContext = defaultTransformContext(),
): TableViewModel {
  const main = results[0]
  const metricNames = new Set(p.query_mode === 'raw' ? [] : p.metrics.map(metricLabel))
  const serverPagination = p.server_pagination && p.page_length > 0
  let rows = main?.data ?? []
  const hasMore = serverPagination && rows.length > p.page_length
  if (hasMore) rows = rows.slice(0, p.page_length)
  const columns: TableColumn[] = (main?.colnames ?? []).map((name, i) => {
    const coltype = main?.coltypes[i] ?? 1
    const isMetric = metricNames.has(name)
    return {
      name,
      label: isMetric ? metricDisplayName(name, ctx) : name,
      coltype,
      isMetric,
      align: coltype === 0 ? 'right' : 'left',
      // per-column override > saved metric's d3format (with the default chart format) > chart format
      numberFormat:
        (isMetric ? p.column_formats[name] : undefined) ??
        (isMetric ? metricFormat(name, p.number_format, ctx) : (p.number_format ?? 'SMART_NUMBER')),
    }
  })
  const totalsRow = p.query_mode !== 'raw' && p.show_totals ? (results[1]?.data[0] ?? null) : null
  return {
    columns,
    rows,
    totals: totalsRow,
    pageSize: p.page_length,
    serverPagination,
    hasMore,
    conditional: p.conditional_formatting ?? [],
    columnWidth: p.column_width,
  }
}
