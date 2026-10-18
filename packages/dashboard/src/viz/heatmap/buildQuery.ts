import type { Dataset } from '../../types/domain'
import type { QueryObject } from '../../types/query'
import type { ExtraFormData, HeatmapParams, ValidationError } from '../../types/viz'
import { baseQuery, clean } from '../shared/query'
import { validateColumn, validateMetric, validateTimeRange } from '../shared/validate'

/** Heatmap: `columns = [x, y]`. */
export function buildHeatmapQuery(p: HeatmapParams, extra: ExtraFormData): QueryObject[] {
  return [
    clean({
      columns: [p.x_axis, p.y_axis].filter((c): c is string => Boolean(c)),
      metrics: p.metric ? [p.metric] : [],
      ...baseQuery(p, extra),
      row_limit: p.row_limit,
    }),
  ]
}

export function validateHeatmap(p: HeatmapParams, ds: Dataset): ValidationError[] {
  return [
    ...validateColumn('x_axis', p.x_axis, ds),
    ...validateColumn('y_axis', p.y_axis, ds),
    ...validateMetric('metric', p.metric, ds),
    ...validateTimeRange('time_range', p.time_range),
  ]
}
