import type { Dataset } from '../../types/domain'
import type { AdhocMetric, Metric } from '../../types/query'
import { metricLabel } from '../../types/query'
import type { ValidationError } from '../../types/viz'
import { isValidTimeRange } from '../../utils/time-range'

const NUMERIC_ONLY = ['SUM', 'AVG', 'MIN', 'MAX']

export function metricExists(ds: Dataset, m: Metric): boolean {
  if (typeof m === 'string') return ds.metrics.some((x) => x.metric_name === m)
  if (m.column === null) return m.aggregate === 'COUNT'
  const col = ds.columns.find((c) => c.column_name === m.column?.column_name)
  if (!col) return false
  return !NUMERIC_ONLY.includes(m.aggregate) || col.type_generic === 0
}

/** Name shown to the user: saved metrics by their verbose name, ad-hoc metrics by their label. */
export function metricDisplayName(m: Metric, ds?: Dataset | null): string {
  if (typeof m !== 'string') return metricLabel(m)
  return ds?.metrics.find((s) => s.metric_name === m)?.verbose_name || m
}

/** Required list of metrics (≥ 1), unique labels, existing in the dataset. */
export function validateMetrics(
  control: string,
  metrics: Metric[] | undefined,
  ds: Dataset,
  required = true,
): ValidationError[] {
  const list = metrics ?? []
  const errors: ValidationError[] = []
  if (required && list.length === 0) errors.push({ control, messageKey: 'validation.atLeastOne' })
  const seen = new Set<string>()
  for (const m of list) {
    const label = metricLabel(m)
    if (seen.has(label))
      errors.push({
        control,
        messageKey: 'validation.duplicateLabel',
        params: { label: metricDisplayName(m, ds) },
      })
    seen.add(label)
    if (!metricExists(ds, m))
      errors.push({ control, messageKey: 'validation.metricMissing', params: { metric: label } })
  }
  return errors
}

/** Exactly one metric. */
export function validateMetric(
  control: string,
  metric: Metric | null | undefined,
  ds: Dataset,
  required = true,
): ValidationError[] {
  if (!metric) return required ? [{ control, messageKey: 'validation.exactlyOne' }] : []
  return metricExists(ds, metric)
    ? []
    : [{ control, messageKey: 'validation.metricMissing', params: { metric: metricLabel(metric) } }]
}

export function validateColumn(
  control: string,
  column: string | null | undefined,
  ds: Dataset,
  required = true,
): ValidationError[] {
  if (!column) return required ? [{ control, messageKey: 'validation.required' }] : []
  return ds.columns.some((c) => c.column_name === column)
    ? []
    : [{ control, messageKey: 'validation.columnMissing', params: { column } }]
}

export function validateColumns(
  control: string,
  columns: string[] | undefined,
  ds: Dataset,
  required = false,
): ValidationError[] {
  const list = columns ?? []
  if (required && list.length === 0) return [{ control, messageKey: 'validation.atLeastOne' }]
  return list.flatMap((c) => validateColumn(control, c, ds))
}

/** Labels must be unique across all metrics of one query. */
export function validateUniqueLabels(
  control: string,
  metrics: Array<Metric | null | undefined>,
  ds?: Dataset | null,
): ValidationError[] {
  const seen = new Set<string>()
  const errors: ValidationError[] = []
  for (const m of metrics) {
    if (!m) continue
    const label = metricLabel(m)
    if (seen.has(label))
      errors.push({
        control,
        messageKey: 'validation.duplicateLabel',
        params: { label: metricDisplayName(m, ds) },
      })
    seen.add(label)
  }
  return errors
}

export function validateTimeRange(
  control: string,
  expr: string | null | undefined,
): ValidationError[] {
  return isValidTimeRange(expr) ? [] : [{ control, messageKey: 'validation.invalidTimeRange' }]
}

export function isAdhoc(m: Metric | null | undefined): m is AdhocMetric {
  return typeof m === 'object' && m !== null
}
