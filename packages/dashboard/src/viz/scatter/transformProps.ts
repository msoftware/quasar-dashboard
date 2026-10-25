import { metricLabel, type QueryResult } from '../../types/query'
import type { ScatterParams } from '../../types/viz'
import { formatAxisNumber, formatCellNumber } from '../../utils/format'
import { escapeHtml } from '../../utils/html'
import {
  baseOption,
  coltypeOf,
  dimensionLabel,
  gridOption,
  legendOption,
  metricDisplayName,
  metricFormat,
  type TransformContext,
} from '../shared/chart-options'
import { axisLabelColor, compareLabels, splitLineColor } from '../shared/xy'

interface Point {
  value: [number, number, number | null]
  name: string
}

/** Scatter ECharts option: one point per entity, optional size metric and color series. */
export function transformScatterProps(
  p: ScatterParams,
  results: QueryResult[],
  ctx: TransformContext,
): Record<string, unknown> {
  const result = results[0]
  const xl = p.x_metric ? metricLabel(p.x_metric) : ''
  const yl = p.y_metric ? metricLabel(p.y_metric) : ''
  const sl = p.size_metric ? metricLabel(p.size_metric) : null
  const entity = p.entity ?? ''
  const groups = new Map<string, Point[]>()
  for (const r of result?.data ?? []) {
    const x = r[xl]
    const y = r[yl]
    if (typeof x !== 'number' || typeof y !== 'number') continue
    const key = p.series
      ? dimensionLabel(r[p.series], coltypeOf(result, p.series), p, ctx.locale)
      : metricDisplayName(yl, ctx)
    const size = sl && typeof r[sl] === 'number' ? (r[sl] as number) : null
    const list = groups.get(key) ?? []
    list.push({
      value: [x, y, size],
      name: dimensionLabel(r[entity], coltypeOf(result, entity), p, ctx.locale),
    })
    groups.set(key, list)
  }
  const sizes = [...groups.values()]
    .flat()
    .map((pt) => pt.value[2])
    .filter((v): v is number => v !== null)
  const minSize = Math.min(...sizes)
  const maxSize = Math.max(...sizes)
  const symbolSize = (value: Point['value']): number => {
    const size = value[2]
    if (size === null || sizes.length === 0 || maxSize === minSize)
      return (p.min_symbol_size + p.max_symbol_size) / 2
    return (
      p.min_symbol_size +
      ((size - minSize) / (maxSize - minSize)) * (p.max_symbol_size - p.min_symbol_size)
    )
  }
  const formatterOf = (metric: string, axis = false) => {
    const spec = metricFormat(metric, p.number_format, ctx)
    return axis
      ? (v: number) => formatAxisNumber(v, spec, ctx.locale)
      : (v: number) => formatCellNumber(v, spec, ctx.locale)
  }
  const fmtX = formatterOf(xl)
  const fmtY = formatterOf(yl)
  const fmtSize = sl ? formatterOf(sl) : fmtY
  const axis = (
    log: boolean,
    title: string,
    metric: string,
    gap: number,
    format: (v: number) => string,
  ) => ({
    type: log ? 'log' : 'value',
    scale: true,
    name: title || metricDisplayName(metric, ctx),
    nameLocation: 'middle',
    nameGap: gap,
    axisLabel: { color: axisLabelColor(ctx.dark), formatter: format },
    splitLine: { lineStyle: { color: splitLineColor(ctx.dark) } },
  })
  return {
    ...baseOption(p, ctx),
    legend: legendOption(
      { ...p, show_legend: p.show_legend !== false && Boolean(p.series) },
      ctx.dark,
    ),
    grid: { ...gridOption(p), bottom: 48, left: 24 },
    tooltip: {
      trigger: 'item',
      formatter: (d: { name: string; value: Point['value'] }) =>
        [
          d.name,
          `${metricDisplayName(xl, ctx)}: ${fmtX(d.value[0])}`,
          `${metricDisplayName(yl, ctx)}: ${fmtY(d.value[1])}`,
          sl && d.value[2] !== null
            ? `${metricDisplayName(sl, ctx)}: ${fmtSize(d.value[2])}`
            : null,
        ]
          .filter((line): line is string => line !== null)
          .map(escapeHtml)
          .join('<br/>'),
    },
    xAxis: axis(p.log_x, p.x_axis_title, xl, 28, formatterOf(xl, true)),
    yAxis: axis(p.log_y, p.y_axis_title, yl, 56, formatterOf(yl, true)),
    series: [...groups.entries()]
      .sort(([a], [b]) => compareLabels(a, b, ctx.locale))
      .map(([name, data]) => ({
        type: 'scatter',
        name,
        data,
        symbolSize,
        emphasis: { focus: 'series', label: { show: true, formatter: '{b}', position: 'top' } },
        itemStyle: { opacity: 0.8 },
      })),
  }
}
