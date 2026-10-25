import { metricLabel, type QueryResult, type ResultValue } from '../../types/query'
import type { HeatmapParams } from '../../types/viz'
import { sequentialColors } from '../../utils/colors'
import { formatCellNumber, formatNumber } from '../../utils/format'
import { escapeHtml } from '../../utils/html'
import {
  baseOption,
  coltypeOf,
  dimensionLabel,
  metricDisplayName,
  metricFormat,
  type TransformContext,
} from '../shared/chart-options'
import { axisLabelColor, compareRawValues } from '../shared/xy'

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
  // cells with a value; axes keyed by the raw value (equal labels stay separate cells), sorted
  // naturally, NULL last
  const rows = (result?.data ?? []).filter((r) => typeof r[label] === 'number')
  const axis = (key: string) => {
    const raws = new Map<string, ResultValue>()
    for (const r of rows) raws.set(JSON.stringify(r[key] ?? null), r[key] ?? null)
    const sorted = [...raws.entries()].sort(([, a], [, b]) => compareRawValues(a, b, ctx.locale))
    return {
      index: new Map(sorted.map(([k], i) => [k, i])),
      labels: sorted.map(([, v]) => dimensionLabel(v, coltypeOf(result, key), p, ctx.locale)),
    }
  }
  const xAxis = axis(xKey)
  const yAxis = axis(yKey)
  const xs = xAxis.labels
  const ys = yAxis.labels
  const raw: Array<[number, number, number]> = []
  for (const r of rows) {
    const v = r[label] as number
    const xi = xAxis.index.get(JSON.stringify(r[xKey] ?? null)) ?? 0
    const yi = yAxis.index.get(JSON.stringify(r[yKey] ?? null)) ?? 0
    raw.push([xi, yi, v])
  }
  raw.sort((a, b) => a[0] - b[0] || a[1] - b[1])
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
  // scale ends and cell labels stay short; the tooltip shows the full value like the table
  const fmt = (v: number) => formatNumber(v, spec, ctx.locale)
  const fmtFull = (v: number) => formatCellNumber(v, spec, ctx.locale)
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
        escapeHtml(`${xs[d.value[0]]} · ${ys[d.value[1]]}: ${fmtFull(d.value[3])}`),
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
