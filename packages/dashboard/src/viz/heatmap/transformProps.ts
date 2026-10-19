import { metricLabel, type QueryResult } from '../../types/query'
import type { HeatmapParams } from '../../types/viz'
import { sequentialColors } from '../../utils/colors'
import { formatNumber } from '../../utils/format'
import { escapeHtml } from '../../utils/html'
import {
  baseOption,
  coltypeOf,
  dimensionLabel,
  metricDisplayName,
  metricFormat,
  type TransformContext,
} from '../shared/chart-options'
import { axisLabelColor } from '../shared/xy'

/** Value per cell: `[xIndex, yIndex, normalized (0..1), raw]`. */
type Cell = [number, number, number, number]

/**
 * Heatmap ECharts option with a sequential `visualMap`. Colors use the value normalized across the
 * whole heatmap, per x (row) or per y (column); labels and tooltips show raw values.
 */
export function transformHeatmapProps(
  p: HeatmapParams,
  results: QueryResult[],
  ctx: TransformContext,
): Record<string, unknown> {
  const result = results[0]
  const label = p.metric ? metricLabel(p.metric) : ''
  const xKey = p.x_axis ?? ''
  const yKey = p.y_axis ?? ''
  const xs: string[] = []
  const ys: string[] = []
  const index = (list: string[], v: string) => {
    const i = list.indexOf(v)
    if (i >= 0) return i
    list.push(v)
    return list.length - 1
  }
  const raw: Array<[number, number, number]> = []
  // sorted dimension values for stable axes
  const rows = [...(result?.data ?? [])].sort(
    (a, b) =>
      String(a[xKey]).localeCompare(String(b[xKey])) ||
      String(a[yKey]).localeCompare(String(b[yKey])),
  )
  for (const r of rows) {
    const v = r[label]
    if (typeof v !== 'number') continue
    const xi = index(xs, dimensionLabel(r[xKey], coltypeOf(result, xKey), p, ctx.locale))
    const yi = index(ys, dimensionLabel(r[yKey], coltypeOf(result, yKey), p, ctx.locale))
    raw.push([xi, yi, v])
  }
  const groupKey = (c: [number, number, number]) =>
    p.normalize_across === 'x' ? c[0] : p.normalize_across === 'y' ? c[1] : 0
  const ranges = new Map<number, { min: number; max: number }>()
  for (const c of raw) {
    const k = groupKey(c)
    const r = ranges.get(k) ?? { min: Infinity, max: -Infinity }
    ranges.set(k, { min: Math.min(r.min, c[2]), max: Math.max(r.max, c[2]) })
  }
  const data: Cell[] = raw.map((c) => {
    const r = ranges.get(groupKey(c)) ?? { min: 0, max: 1 }
    const norm = r.max === r.min ? 1 : (c[2] - r.min) / (r.max - r.min)
    return [c[0], c[1], Math.round(norm * 1e6) / 1e6, c[2]]
  })
  const spec = metricFormat(label, p.number_format, ctx)
  const fmt = (v: number) => formatNumber(v, spec, ctx.locale)
  // scale ends: real values for one common scale, otherwise relative ("low"/"high" per row/column)
  const values = raw.map((c) => c[2])
  const scaleText =
    p.normalize_across === 'heatmap' && values.length > 0
      ? [fmt(Math.max(...values)), fmt(Math.min(...values))]
      : [ctx.labels.high, ctx.labels.low]
  const pos = p.legend_position ?? 'bottom'
  const vertical = pos === 'left' || pos === 'right'
  return {
    ...baseOption(p, ctx),
    tooltip: {
      trigger: 'item',
      formatter: (d: { value: Cell }) =>
        escapeHtml(`${xs[d.value[0]]} · ${ys[d.value[1]]}: ${fmt(d.value[3])}`),
    },
    grid: {
      left: pos === 'left' && p.show_legend !== false ? 70 : 16,
      right: pos === 'right' && p.show_legend !== false ? 70 : 16,
      top: pos === 'top' && p.show_legend !== false ? 56 : 16,
      bottom: pos === 'bottom' && p.show_legend !== false ? 56 : 16,
    },
    xAxis: {
      type: 'category',
      data: xs,
      splitArea: { show: true },
      axisLabel: { color: axisLabelColor(ctx.dark), hideOverlap: true },
    },
    yAxis: {
      type: 'category',
      data: ys,
      splitArea: { show: true },
      axisLabel: { color: axisLabelColor(ctx.dark) },
    },
    visualMap: {
      show: p.show_legend !== false,
      min: 0,
      max: 1,
      dimension: 2,
      calculable: false,
      orient: vertical ? 'vertical' : 'horizontal',
      [pos]: 0,
      ...(vertical ? { top: 'middle' } : { left: 'center' }),
      inRange: { color: sequentialColors(p.linear_color_scheme) },
      text: scaleText,
      textStyle: { color: axisLabelColor(ctx.dark) },
    },
    series: [
      {
        type: 'heatmap',
        name: metricDisplayName(label, ctx),
        data,
        label: {
          show: p.show_values,
          formatter: (d: { value: Cell }) => fmt(d.value[3]),
        },
        emphasis: { itemStyle: { borderColor: ctx.dark ? '#fff' : '#333', borderWidth: 1 } },
      },
    ],
  }
}
