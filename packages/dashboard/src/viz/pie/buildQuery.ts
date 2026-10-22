import type { Dataset } from '../../types/domain'
import { metricLabel, type OrderBy, type QueryObject } from '../../types/query'
import type { ExtraFormData, PieParams, ValidationError } from '../../types/viz'
import { baseQuery, clean } from '../shared/query'
import { validateColumn, validateMetric, validateTimeRange } from '../shared/validate'

/**
 * Pie: `columns = [dim]`, `orderby = [[metric, !sort_desc]]`. A second query without group-by
 * returns the grand total: when `row_limit` cuts off slices, "Others" and the percentages still
 * refer to the whole (additive metrics).
 */
export function buildPieQuery(p: PieParams, extra: ExtraFormData): QueryObject[] {
  const label = p.metric ? metricLabel(p.metric) : null
  const metrics = p.metric ? [p.metric] : []
  const base = baseQuery(p, extra)
  const main = clean({
    columns: p.groupby ? [p.groupby] : [],
    metrics,
    ...base,
    ...(label && { orderby: [[label, !p.sort_desc] as OrderBy] }),
    row_limit: p.row_limit,
  })
  if (!p.metric || !p.groupby) return [main]
  return [main, clean({ columns: [], metrics, ...base, time_grain: null, row_limit: 1 })]
}

export function validatePie(p: PieParams, ds: Dataset): ValidationError[] {
  return [
    ...validateColumn('groupby', p.groupby, ds),
    ...validateMetric('metric', p.metric, ds),
    ...validateTimeRange('time_range', p.time_range),
  ]
}
