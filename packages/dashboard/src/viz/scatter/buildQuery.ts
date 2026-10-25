import type { Dataset } from '../../types/domain'
import type { Metric, QueryObject } from '../../types/query'
import type { ExtraFormData, ScatterParams, ValidationError } from '../../types/viz'
import { baseQuery, clean } from '../shared/query'
import {
  validateColumn,
  validateColumns,
  validateMetric,
  validateTimeRange,
  validateUniqueLabels,
} from '../shared/validate'

/** Scatter: `columns = [entity, series?]`, `metrics = [x, y, size?]`. */
export function buildScatterQuery(p: ScatterParams, extra: ExtraFormData): QueryObject[] {
  const metrics = [p.x_metric, p.y_metric, p.size_metric].filter((m): m is Metric => Boolean(m))
  return [
    clean({
      columns: [p.entity, p.series].filter((c): c is string => Boolean(c)),
      metrics,
      ...baseQuery(p, extra, { timeGrain: false }),
      row_limit: p.row_limit,
    }),
  ]
}

export function validateScatter(p: ScatterParams, ds: Dataset): ValidationError[] {
  return [
    ...validateMetric('x_metric', p.x_metric, ds),
    ...validateMetric('y_metric', p.y_metric, ds),
    ...validateMetric('size_metric', p.size_metric, ds, false),
    ...validateColumn('entity', p.entity, ds),
    ...validateColumns('series', p.series ? [p.series] : [], ds),
    ...validateUniqueLabels('y_metric', [p.x_metric, p.y_metric], ds),
    ...validateTimeRange('time_range', p.time_range),
  ]
}
