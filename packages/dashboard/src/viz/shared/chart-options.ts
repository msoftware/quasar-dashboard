import type { Dataset, GenericDataType } from '../../types/domain'
import type { Metric, QueryResult, ResultValue } from '../../types/query'
import type { CommonParams } from '../../types/viz'
import { categoricalColors } from '../../utils/colors'
import { dateFormatForGrain, formatDate, formatNumber, NULL_LABEL } from '../../utils/format'

/**
 * Display name and number format of the dataset's saved metrics, by metric name; `additive` when
 * the expression is a plain `SUM(…)` or `COUNT(…)` (parts add up to the whole).
 */
export type MetricMeta = Record<
  string,
  { label: string; format: string | null; additive?: boolean }
>

/** Context passed to every `transformProps` (locale, dark mode, translated labels). */
export interface TransformContext {
  locale: string
  dark: boolean
  /** Disable animations (tests). */
  animation: boolean
  labels: { others: string; total: string; subtotal: string; low: string; high: string }
  /** Saved metrics of the chart's dataset (verbose name, d3format). */
  metrics?: MetricMeta
}

/** A single `SUM(…)` / `COUNT(…)` call (not `COUNT(DISTINCT …)`), e.g. `SUM(amount)`, `COUNT(*)`. */
const ADDITIVE_EXPRESSION = /^\s*(?:sum|count)\s*\(\s*(?!distinct\b)[^()]*\)\s*$/i

/** Verbose names, d3formats and additivity of the dataset's saved metrics. */
export function metricMetaOf(dataset: Dataset | null | undefined): MetricMeta {
  return Object.fromEntries(
    (dataset?.metrics ?? []).map((m) => [
      m.metric_name,
      {
        label: m.verbose_name || m.metric_name,
        format: m.d3format || null,
        additive: ADDITIVE_EXPRESSION.test(m.expression),
      },
    ]),
  )
}

/**
 * Whether the values of a metric over disjoint groups add up to its value over all of them
 * (`SUM`, `COUNT`; not `AVG`, `COUNT_DISTINCT`, `MIN`, `MAX`). Saved metrics via `MetricMeta`.
 */
export function isAdditiveMetric(
  metric: Metric | null | undefined,
  ctx: TransformContext,
): boolean {
  if (!metric) return false
  if (typeof metric === 'string') return ctx.metrics?.[metric]?.additive === true
  return metric.aggregate === 'SUM' || metric.aggregate === 'COUNT'
}

/** Display name of a metric column: verbose name of a saved metric, otherwise its label. */
export function metricDisplayName(label: string, ctx: TransformContext): string {
  return ctx.metrics?.[label]?.label ?? label
}

/**
 * Number format of a metric: an explicitly chosen chart format wins; with the default
 * `SMART_NUMBER` the saved metric's own d3format applies.
 */
export function metricFormat(
  label: string,
  chartFormat: string | null | undefined,
  ctx: TransformContext,
): string {
  const chart = chartFormat ?? 'SMART_NUMBER'
  const own = ctx.metrics?.[label]?.format
  return chart === 'SMART_NUMBER' && own ? own : chart
}

/** Common format of several metrics (axis labels), or the chart format if they differ. */
export function sharedMetricFormat(
  labels: string[],
  chartFormat: string | null | undefined,
  ctx: TransformContext,
): string {
  const formats = new Set(labels.map((l) => metricFormat(l, chartFormat, ctx)))
  return formats.size === 1 ? [...formats][0]! : (chartFormat ?? 'SMART_NUMBER')
}

export const defaultTransformContext = (
  over: Partial<TransformContext> = {},
): TransformContext => ({
  locale: 'en',
  dark: false,
  animation: false,
  labels: { others: 'Others', total: 'Total', subtotal: 'Subtotal', low: 'Low', high: 'High' },
  ...over,
})

export function coltypeOf(
  result: QueryResult | undefined,
  column: string,
): GenericDataType | undefined {
  if (!result) return undefined
  const i = result.colnames.indexOf(column)
  return i >= 0 ? result.coltypes[i] : undefined
}

export { NULL_LABEL }

/** Label of a dimension value for axes/legends. */
export function dimensionLabel(
  value: ResultValue | undefined,
  coltype: GenericDataType | undefined,
  params: Partial<CommonParams>,
  locale: string,
  nullLabel = NULL_LABEL,
): string {
  if (value === null || value === undefined) return nullLabel
  if (coltype === 2 && typeof value === 'number') {
    const spec =
      params.date_format && params.date_format !== 'smart_date'
        ? params.date_format
        : dateFormatForGrain(params.time_grain_sqla)
    return formatDate(value, spec, locale)
  }
  return String(value)
}

export function numberFormatter(
  params: Partial<CommonParams>,
  locale: string,
): (v: unknown) => string {
  return (v: unknown) =>
    typeof v === 'number'
      ? formatNumber(v, params.number_format ?? 'SMART_NUMBER', locale)
      : String(v ?? '')
}

/** Legend block of an ECharts option. */
export function legendOption(
  params: Partial<CommonParams>,
  dark: boolean,
): Record<string, unknown> {
  const pos = params.legend_position ?? 'top'
  const vertical = pos === 'left' || pos === 'right'
  return {
    show: params.show_legend !== false,
    type: 'scroll',
    orient: vertical ? 'vertical' : 'horizontal',
    [pos]: vertical ? 0 : 0,
    ...(vertical ? { top: 'middle' } : { left: 'center' }),
    textStyle: { color: dark ? '#e0e0e0' : '#424242' },
  }
}

/** Grid margins depending on legend position (keeps space for the legend). */
export function gridOption(params: Partial<CommonParams>): Record<string, unknown> {
  const show = params.show_legend !== false
  const pos = params.legend_position ?? 'top'
  return {
    left: show && pos === 'left' ? 120 : 16,
    right: show && pos === 'right' ? 120 : 24,
    top: show && pos === 'top' ? 40 : 16,
    bottom: show && pos === 'bottom' ? 40 : 16,
  }
}

export function baseOption(
  params: Partial<CommonParams>,
  ctx: TransformContext,
): Record<string, unknown> {
  return {
    animation: ctx.animation,
    backgroundColor: 'transparent',
    color: categoricalColors(params.color_scheme),
    aria: { enabled: true, decal: { show: false } },
  }
}
