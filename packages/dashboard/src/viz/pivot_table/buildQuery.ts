import type { Dataset } from '../../types/domain'
import type { QueryObject } from '../../types/query'
import type { ExtraFormData, PivotParams, ValidationError } from '../../types/viz'
import { pivotGroupings } from '../../utils/pivot'
import { baseQuery, clean } from '../shared/query'
import { validateColumns, validateMetrics, validateTimeRange } from '../shared/validate'

/**
 * Pivot table: several queries – Q0 `rows ∪ cols`, Q1 `rows`, Q2 `cols`, Q3 `[]` (+ subtotal
 * groupings), so totals are correct for non-additive metrics.
 */
export function buildPivotQuery(p: PivotParams, extra: ExtraFormData): QueryObject[] {
  const base = baseQuery(p, extra)
  return pivotGroupings(p).map((g) =>
    clean({
      columns: [...p.groupbyRows.slice(0, g.rows), ...p.groupbyColumns.slice(0, g.cols)],
      metrics: p.metrics,
      ...base,
      row_limit: p.row_limit,
    }),
  )
}

export function validatePivot(p: PivotParams, ds: Dataset): ValidationError[] {
  const errors = [
    ...validateColumns('groupbyRows', p.groupbyRows, ds, true),
    ...validateColumns('groupbyColumns', p.groupbyColumns, ds),
    ...validateMetrics('metrics', p.metrics, ds),
    ...validateTimeRange('time_range', p.time_range),
  ]
  const overlap = p.groupbyRows.find((c) => p.groupbyColumns.includes(c))
  if (overlap)
    errors.push({
      control: 'groupbyColumns',
      messageKey: 'validation.duplicateLabel',
      params: { label: overlap },
    })
  return errors
}
