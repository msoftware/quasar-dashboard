import { metricLabel, type QueryResult } from '../../types/query'
import type { PieParams } from '../../types/viz'
import { formatNumber } from '../../utils/format'
import { escapeHtml } from '../../utils/html'
import {
  baseOption,
  coltypeOf,
  dimensionLabel,
  legendOption,
  type TransformContext,
} from '../shared/chart-options'

/** ECharts option; slices from rank `others_threshold` on are merged into "Others". */
export function transformPieProps(
  p: PieParams,
  results: QueryResult[],
  ctx: TransformContext,
): Record<string, unknown> {
  const result = results[0]
  const label = p.metric ? metricLabel(p.metric) : ''
  const dim = p.groupby ?? ''
  let data = (result?.data ?? []).map((r) => ({
    name: dimensionLabel(r[dim], coltypeOf(result, dim), p, ctx.locale),
    value: typeof r[label] === 'number' ? (r[label] as number) : 0,
  }))
  const n = p.others_threshold
  if (n > 0 && data.length > n) {
    const rest = data.slice(n - 1)
    data = [
      ...data.slice(0, n - 1),
      { name: ctx.labels.others, value: rest.reduce((s, d) => s + d.value, 0) },
    ]
  }
  const total = data.reduce((s, d) => s + d.value, 0)
  const fmt = (v: number) => formatNumber(v, p.number_format, ctx.locale)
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
        name: label,
        radius: p.donut ? [`${p.inner_radius}%`, outer] : [0, outer],
        center: [legendRight ? '36%' : '50%', legendBottom ? '44%' : '52%'],
        ...(p.rose_type !== 'none' && { roseType: p.rose_type }),
        data,
        label: {
          show: p.label_type !== 'none',
          formatter: (d: { name: string; value: number }) => labelText(d),
          color: ctx.dark ? '#e0e0e0' : '#424242',
        },
        itemStyle: { borderColor: ctx.dark ? '#121212' : '#ffffff', borderWidth: 1 },
      },
    ],
  }
}
