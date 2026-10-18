import type { GenericDataType } from '../../types/domain'
import type { QueryResult, ResultValue } from '../../types/query'
import type { CommonParams } from '../../types/viz'
import { categoricalColors } from '../../utils/colors'
import { dateFormatForGrain, formatDate, formatNumber } from '../../utils/format'

/** Context passed to every `transformProps` (locale, dark mode, translated labels). */
export interface TransformContext {
  locale: string
  dark: boolean
  /** Disable animations (tests). */
  animation: boolean
  labels: { others: string; total: string; subtotal: string }
}

export const defaultTransformContext = (
  over: Partial<TransformContext> = {},
): TransformContext => ({
  locale: 'en',
  dark: false,
  animation: false,
  labels: { others: 'Others', total: 'Total', subtotal: 'Subtotal' },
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

/** Display label of NULL dimension values. */
export const NULL_LABEL = '∅'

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
