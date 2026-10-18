import type { Dataset } from '../../types/domain'
import type { QueryObject } from '../../types/query'
import type { ExtraFormData, TableParams, ValidationError } from '../../types/viz'
import { baseQuery, clean, orderByOrUndefined } from '../shared/query'
import { validateColumns, validateMetrics, validateTimeRange } from '../shared/validate'

/**
 * Table: aggregate → `columns = groupby`; raw → `metrics = null`.
 * With totals an additional query without group-by computes correct totals (also for AVG etc.).
 * With server pagination the first page (+1 row to detect further pages) is queried.
 */
export function buildTableQuery(p: TableParams, extra: ExtraFormData): QueryObject[] {
  const base = baseQuery(p, extra)
  const paging = p.server_pagination && p.page_length > 0
  const limit = paging ? p.page_length + 1 : p.row_limit
  if (p.query_mode === 'raw') {
    return [
      clean({
        columns: p.all_columns,
        metrics: null,
        ...base,
        time_grain: null,
        orderby: orderByOrUndefined(
          p.orderby.filter(([key]) => typeof key === 'string' && p.all_columns.includes(key)),
        ),
        row_limit: limit,
        ...(paging && { row_offset: 0 }),
      }),
    ]
  }
  const main: QueryObject = clean({
    columns: p.groupby,
    metrics: p.metrics,
    ...base,
    orderby: orderByOrUndefined(p.orderby),
    row_limit: limit,
    ...(paging && { row_offset: 0 }),
  })
  if (!p.show_totals) return [main]
  return [main, clean({ columns: [], metrics: p.metrics, ...base, time_grain: null, row_limit: 1 })]
}

export function validateTable(p: TableParams, ds: Dataset): ValidationError[] {
  const errors: ValidationError[] = [...validateTimeRange('time_range', p.time_range)]
  if (p.query_mode === 'raw') {
    errors.push(...validateColumns('all_columns', p.all_columns, ds, true))
  } else {
    errors.push(...validateMetrics('metrics', p.metrics, ds, true))
    errors.push(...validateColumns('groupby', p.groupby, ds))
  }
  return errors
}
