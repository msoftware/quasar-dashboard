import type { QueryResult } from '../../types/query'
import type { LineParams } from '../../types/viz'
import {
  baseOption,
  gridOption,
  legendOption,
  type TransformContext,
} from '../shared/chart-options'
import {
  axisLabelColor,
  expandSeries,
  pivotXY,
  splitLineColor,
  valueFormatter,
  zoomOption,
} from '../shared/xy'

/** Line/area chart ECharts option. */
export function transformLineProps(
  p: LineParams,
  results: QueryResult[],
  ctx: TransformContext,
): Record<string, unknown> {
  const pivot = pivotXY(p, results[0], ctx)
  const filled =
    p.null_handling === 'zero'
      ? pivot.series.map((s) => ({ ...s, data: s.data.map((v) => v ?? 0) }))
      : pivot.series
  const expand = p.stack === 'expand'
  const series = expand ? expandSeries(filled) : filled
  const format = valueFormatter(p, ctx, expand)
  return {
    ...baseOption(p, ctx),
    legend: legendOption(p, ctx.dark),
    grid: gridOption(p),
    tooltip: { trigger: 'axis', valueFormatter: format },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: pivot.categories,
      name: p.x_axis_title || undefined,
      nameLocation: 'middle',
      nameGap: 32,
      axisLabel: { color: axisLabelColor(ctx.dark), hideOverlap: true },
    },
    yAxis: {
      type: 'value',
      name: p.y_axis_title || undefined,
      nameLocation: 'middle',
      nameGap: 56,
      ...(expand && { max: 1 }),
      axisLabel: { color: axisLabelColor(ctx.dark), formatter: format },
      splitLine: { lineStyle: { color: splitLineColor(ctx.dark) } },
    },
    dataZoom: zoomOption(p, false),
    series: series.map((s) => ({
      type: 'line',
      name: s.name,
      data: s.data,
      tooltip: { valueFormatter: valueFormatter(p, ctx, expand, s.metric) },
      smooth: p.series_type === 'smooth',
      ...(p.series_type === 'step' && { step: 'middle' }),
      showSymbol: p.markers,
      symbolSize: 6,
      connectNulls: p.null_handling === 'connect',
      ...(p.stack !== 'none' && { stack: 'total' }),
      ...(p.area && { areaStyle: { opacity: 0.25 } }),
      emphasis: { focus: 'series' },
    })),
  }
}
