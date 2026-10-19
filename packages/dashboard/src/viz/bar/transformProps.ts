import type { QueryResult } from '../../types/query'
import type { BarParams } from '../../types/viz'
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

/** Bar chart ECharts option; series → datasets pivoting happens client side. */
export function transformBarProps(
  p: BarParams,
  results: QueryResult[],
  ctx: TransformContext,
): Record<string, unknown> {
  const { categories, series } = pivotXY(p, results[0], ctx)
  const expand = p.stack === 'expand'
  const data = expand ? expandSeries(series) : series
  const format = valueFormatter(p, ctx, expand)
  const horizontal = p.orientation === 'horizontal'
  const categoryAxis = {
    type: 'category',
    data: categories,
    name: p.x_axis_title || undefined,
    nameLocation: 'middle',
    nameGap: horizontal ? 80 : 32,
    axisLabel: { color: axisLabelColor(ctx.dark), hideOverlap: true },
  }
  const valueAxis = {
    type: 'value',
    name: p.y_axis_title || undefined,
    nameLocation: 'middle',
    nameGap: horizontal ? 28 : 56,
    ...(expand && { max: 1 }),
    axisLabel: { color: axisLabelColor(ctx.dark), formatter: format },
    splitLine: { lineStyle: { color: splitLineColor(ctx.dark) } },
  }
  return {
    ...baseOption(p, ctx),
    legend: legendOption(p, ctx.dark),
    grid: gridOption(p),
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: format },
    xAxis: horizontal ? valueAxis : categoryAxis,
    yAxis: horizontal ? { ...categoryAxis, inverse: true } : valueAxis,
    dataZoom: zoomOption(p, horizontal),
    series: data.map((s) => {
      // each metric keeps its own format (e.g. a saved metric's d3format) in tooltip and labels
      const seriesFormat = valueFormatter(p, ctx, expand, s.metric)
      return {
        type: 'bar',
        name: s.name,
        data: s.data,
        ...(p.stack !== 'none' && { stack: 'total' }),
        emphasis: { focus: 'series' },
        tooltip: { valueFormatter: seriesFormat },
        label: {
          show: p.show_value,
          position: p.stack !== 'none' ? 'inside' : horizontal ? 'right' : 'top',
          formatter: (v: { value: number }) => seriesFormat(v.value),
        },
      }
    }),
  }
}
