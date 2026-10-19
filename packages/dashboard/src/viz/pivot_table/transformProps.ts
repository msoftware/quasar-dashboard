import type { QueryResult } from '../../types/query'
import type { PivotParams } from '../../types/viz'
import { formatValue } from '../../utils/format'
import { buildPivot, type PivotModel } from '../../utils/pivot'
import { metricDisplayName, type TransformContext } from '../shared/chart-options'

/** Pivot model (reshaping only, in `utils/pivot.ts`). */
export function transformPivotProps(
  p: PivotParams,
  results: QueryResult[],
  ctx: TransformContext,
): PivotModel {
  return buildPivot(p, results, {
    total: ctx.labels.total,
    subtotal: ctx.labels.subtotal,
    format: (value, coltype) =>
      formatValue(value, coltype, { dateFormat: p.date_format, locale: ctx.locale }),
    metricLabel: (metric) => metricDisplayName(metric, ctx),
  })
}
