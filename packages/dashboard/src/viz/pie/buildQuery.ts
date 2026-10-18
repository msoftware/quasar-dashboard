import type { Dataset } from '../../types/domain'
import { metricLabel, type OrderBy, type QueryObject } from '../../types/query'
import type { ExtraFormData, PieParams, ValidationError } from '../../types/viz'
import { baseQuery, clean } from '../shared/query'
import { validateColumn, validateMetric, validateTimeRange } from '../shared/validate'

/** Pie: `columns = [dim]`, `orderby = [[metric, !sort_desc]]`. */
export function buildPieQuery(p: PieParams, extra: ExtraFormData): QueryObject[] {
  const label = p.metric ? metricLabel(p.metric) : null
  return [
    clean({
      columns: p.groupby ? [p.groupby] : [],
      metrics: p.metric ? [p.metric] : [],
      ...baseQuery(p, extra),
      ...(label && { orderby: [[label, !p.sort_desc] as OrderBy] }),
      row_limit: p.row_limit,
    }),
  ]
}

export function validatePie(p: PieParams, ds: Dataset): ValidationError[] {
  return [
    ...validateColumn('groupby', p.groupby, ds),
    ...validateMetric('metric', p.metric, ds),
    ...validateTimeRange('time_range', p.time_range),
  ]
}
