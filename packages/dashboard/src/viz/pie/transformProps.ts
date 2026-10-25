import { MAX_ROW_LIMIT, metricLabel, type QueryResult } from '../../types/query'
import type { PieParams } from '../../types/viz'
import { formatCellNumber, formatNumber } from '../../utils/format'
import { escapeHtml } from '../../utils/html'
import {
  baseOption,
  coltypeOf,
  dimensionLabel,
  isAdditiveMetric,
  legendOption,
  metricDisplayName,
  metricFormat,
  type TransformContext,
} from '../shared/chart-options'

/**
 * ECharts option; slices from rank `others_threshold` on are merged into "Others". If `row_limit`
 * cut off slices and the metric is additive, "Others" also holds the rest up to the grand total
 * (second query), so it and the percentages refer to the whole.
 */
export function transformPieProps(
  p: PieParams,
  results: QueryResult[],
  ctx: TransformContext,
  /** Chart width in px: outside labels wrap within the space next to the pie. */
  width?: number,
): Record<string, unknown> {
  const result = results[0]
  const label = p.metric ? metricLabel(p.metric) : ''
  const dim = p.groupby ?? ''
  const rows = result?.data ?? []
  let data = rows.map((r) => ({
    name: dimensionLabel(r[dim], coltypeOf(result, dim), p, ctx.locale),
    value: typeof r[label] === 'number' ? (r[label] as number) : 0,
  }))
  const sum = (items: Array<{ value: number }>) => items.reduce((s, d) => s + d.value, 0)
  // slices cut off by row_limit: the rest up to the grand total (additive metrics only); tiny
  // differences are floating point noise of the subtraction
  const grandTotal = results[1]?.data[0]?.[label]
  const truncated = rows.length >= (p.row_limit || MAX_ROW_LIMIT)
  const missing =
    truncated && typeof grandTotal === 'number' && isAdditiveMetric(p.metric, ctx)
      ? grandTotal - sum(data)
      : 0
  const hidden = missing > 1e-9 * Math.max(1, Math.abs(grandTotal as number)) ? missing : 0
  const n = p.others_threshold
  if (n > 0 && data.length + (hidden ? 1 : 0) > n) {
    data = [
      ...data.slice(0, n - 1),
      { name: ctx.labels.others, value: sum(data.slice(n - 1)) + hidden },
    ]
  } else if (hidden) {
    data = [...data, { name: ctx.labels.others, value: hidden }]
  }
  const total = data.reduce((s, d) => s + d.value, 0)
  const spec = metricFormat(label, p.number_format, ctx)
  const fmt = (v: number) => formatCellNumber(v, spec, ctx.locale)
  const pct = (v: number) => formatNumber(total ? v / total : 0, '.1%', ctx.locale)
  const labelText = (d: { name: string; value: number }): string => {
    switch (p.label_type) {
      case 'name':
        return d.name
      case 'value':
        return fmt(d.value)
      case 'percent':
        return pct(d.value)
      case 'name_value':
        return `${d.name}: ${fmt(d.value)}`
      case 'name_percent':
        return `${d.name}: ${pct(d.value)}`
      default:
        return ''
    }
  }
  const legendRight = p.show_legend !== false && (p.legend_position ?? 'right') === 'right'
  const legendBottom = p.show_legend !== false && p.legend_position === 'bottom'
  // leave room for outside labels next to / above the legend
  const outer = legendRight || legendBottom ? '60%' : '72%'
  return {
    ...baseOption(p, ctx),
    legend: legendOption(p, ctx.dark),
    tooltip: {
      trigger: 'item',
      formatter: (d: { name: string; value: number }) =>
        escapeHtml(`${d.name}: ${fmt(d.value)} (${pct(d.value)})`),
    },
    series: [
      {
        type: 'pie',
        name: metricDisplayName(label, ctx),
        radius: p.donut ? [`${p.inner_radius}%`, outer] : [0, outer],
        center: [legendRight ? '36%' : '50%', legendBottom ? '44%' : '52%'],
        ...(p.rose_type !== 'none' && { roseType: p.rose_type }),
        data,
        label: {
          show: p.label_type !== 'none',
          formatter: (d: { name: string; value: number }) => labelText(d),
          color: ctx.dark ? '#e0e0e0' : '#424242',
          // long labels wrap instead of being cut off with "…"
          ...(width && { overflow: 'break', width: Math.max(64, Math.round(width * 0.2)) }),
        },
        labelLayout: { hideOverlap: true },
        itemStyle: { borderColor: ctx.dark ? '#121212' : '#ffffff', borderWidth: 1 },
      },
    ],
  }
}
