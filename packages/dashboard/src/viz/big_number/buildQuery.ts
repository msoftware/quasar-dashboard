import type { Dataset } from '../../types/domain'
import type { OrderBy, QueryObject } from '../../types/query'
import type { BigNumberParams, ExtraFormData, ValidationError } from '../../types/viz'
import { baseQuery, clean, isTemporal } from '../shared/query'
import { validateColumn, validateMetric, validateTimeRange } from '../shared/validate'

/**
 * Big Number: with trend `columns = [granularity]`, `time_grain`, `orderby = [[time, false]]`
 * (newest first, so `row_limit` keeps the latest periods; the client sorts ascending); without
 * trend a single number (no time column).
 */
export function buildBigNumberQuery(p: BigNumberParams, extra: ExtraFormData): QueryObject[] {
  const metrics = p.metric ? [p.metric] : []
  const base = baseQuery(p, extra)
  if (!p.show_trend || !base.granularity) {
    return [clean({ columns: [], metrics, ...base, time_grain: null, row_limit: 1 })]
  }
  return [
    clean({
      columns: [base.granularity],
      metrics,
      ...base,
      time_grain: base.time_grain ?? 'P1D',
      orderby: [[base.granularity, false] as OrderBy],
      row_limit: p.row_limit,
      is_timeseries: true,
    }),
  ]
}

export function validateBigNumber(p: BigNumberParams, ds: Dataset): ValidationError[] {
  const errors = [
    ...validateMetric('metric', p.metric, ds),
    ...validateTimeRange('time_range', p.time_range),
  ]
  if (p.show_trend) {
    errors.push(...validateColumn('granularity_sqla', p.granularity_sqla, ds))
    if (p.granularity_sqla && !isTemporal(ds, p.granularity_sqla)) {
      errors.push({
        control: 'granularity_sqla',
        messageKey: 'validation.columnMissing',
        params: { column: p.granularity_sqla },
      })
    }
    if (!p.time_grain_sqla)
      errors.push({ control: 'time_grain_sqla', messageKey: 'validation.required' })
    if (!Number.isInteger(p.compare_lag) || p.compare_lag < 1) {
      errors.push({ control: 'compare_lag', messageKey: 'validation.minValue', params: { min: 1 } })
    }
  }
  return errors
}
