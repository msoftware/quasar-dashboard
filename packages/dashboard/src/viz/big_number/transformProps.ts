import { metricLabel, type QueryResult } from '../../types/query'
import type { BigNumberParams } from '../../types/viz'
import { categoricalColors } from '../../utils/colors'
import { formatNumber } from '../../utils/format'
import { metricFormat, type TransformContext } from '../shared/chart-options'

export interface BigNumberViewModel {
  value: number | null
  formatted: string
  /** Value `compare_lag` periods before the last one. */
  previous: number | null
  /** Relative change (0.1 = +10 %), `null` without comparison value. */
  change: number | null
  changeFormatted: string | null
  /** Positive = good (green), depends on `increase_is_good`. */
  sentiment: 'positive' | 'negative' | 'neutral'
  subheader: string
  sparkline: Record<string, unknown> | null
}

export function transformBigNumberProps(
  p: BigNumberParams,
  results: QueryResult[],
  ctx: TransformContext,
): BigNumberViewModel {
  const result = results[0]
  const label = p.metric ? metricLabel(p.metric) : ''
  const timeColumn = result?.colnames.find((c, i) => result.coltypes[i] === 2) ?? null
  // the query returns the newest periods first (row_limit keeps the latest); oldest first here
  const points = (result?.data ?? [])
    .map((r) => [r[timeColumn ?? ''], r[label]] as const)
    .filter((pt): pt is readonly [number, number | null] => typeof pt[0] === 'number')
    .sort((a, b) => a[0] - b[0])

  let value: number | null
  let previous: number | null = null
  if (p.show_trend && timeColumn) {
    const values = points.map(([, v]) => (typeof v === 'number' ? v : null))
    const lastIndex = values.length - 1
    value = lastIndex >= 0 ? (values[lastIndex] ?? null) : null
    const prevIndex = lastIndex - Math.max(1, p.compare_lag)
    previous = prevIndex >= 0 ? (values[prevIndex] ?? null) : null
  } else {
    const v = result?.data[0]?.[label]
    value = typeof v === 'number' ? v : null
  }

  const change =
    value !== null && previous !== null && previous !== 0
      ? (value - previous) / Math.abs(previous)
      : null
  const sentiment: BigNumberViewModel['sentiment'] =
    change === null || change === 0
      ? 'neutral'
      : change > 0 === (p.increase_is_good !== false)
        ? 'positive'
        : 'negative'
  const color = categoricalColors(p.color_scheme)[0] ?? '#1976d2'

  const sparkline =
    p.show_trend && p.show_sparkline && points.length > 1
      ? {
          animation: ctx.animation,
          backgroundColor: 'transparent',
          grid: { left: 0, right: 0, top: 4, bottom: 0 },
          xAxis: { type: 'time', show: false },
          yAxis: { type: 'value', show: false, scale: true },
          tooltip: { trigger: 'axis' },
          series: [
            {
              type: 'line',
              data: points.map(([t, v]) => [t, v]),
              showSymbol: false,
              smooth: true,
              lineStyle: { width: 2, color },
              areaStyle: { color, opacity: 0.12 },
            },
          ],
        }
      : null

  return {
    value,
    formatted: formatNumber(value, metricFormat(label, p.number_format, ctx), ctx.locale),
    previous,
    change,
    changeFormatted:
      change === null ? null : `${change > 0 ? '+' : ''}${formatNumber(change, '.1%', ctx.locale)}`,
    sentiment,
    subheader: p.subheader ?? '',
    sparkline,
  }
}
