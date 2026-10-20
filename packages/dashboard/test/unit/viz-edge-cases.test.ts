import { beforeAll, describe, expect, it } from 'vitest'
import { seedTables } from '@jentsch/mock-backend'
import type {
  BarParams,
  BigNumberParams,
  Dataset,
  GenericDataType,
  HeatmapParams,
  LineParams,
  PieParams,
  PivotParams,
  QueryResult,
  ResultValue,
  ScatterParams,
  TableParams,
  VizPlugin,
} from '../../src/types'
import { registerBuiltinVizTypes } from '../../src/viz/builtins'
import { getVizPlugin } from '../../src/viz/registry'
import { initialParams } from '../../src/viz/shared/params'
import {
  defaultTransformContext,
  metricDisplayName,
  metricFormat,
} from '../../src/viz/shared/chart-options'
import { transformBarProps } from '../../src/viz/bar/transformProps'
import { buildBigNumberQuery, validateBigNumber } from '../../src/viz/big_number/buildQuery'
import { transformBigNumberProps } from '../../src/viz/big_number/transformProps'
import { buildHeatmapQuery } from '../../src/viz/heatmap/buildQuery'
import { transformHeatmapProps } from '../../src/viz/heatmap/transformProps'
import { transformLineProps } from '../../src/viz/line/transformProps'
import { buildPieQuery } from '../../src/viz/pie/buildQuery'
import { transformPieProps } from '../../src/viz/pie/transformProps'
import { buildPivotQuery, validatePivot } from '../../src/viz/pivot_table/buildQuery'
import { buildScatterQuery, validateScatter } from '../../src/viz/scatter/buildQuery'
import { transformScatterProps } from '../../src/viz/scatter/transformProps'
import { buildTableQuery } from '../../src/viz/table/buildQuery'
import { conditionalColor, transformTableProps } from '../../src/viz/table/transformProps'

const sales = seedTables().datasets.find((d) => d.table_name === 'sales') as Dataset
const ctx = defaultTransformContext({ locale: 'en' })
const darkCtx = defaultTransformContext({ locale: 'de', dark: true })
const noExtra = { filters: [] }

beforeAll(registerBuiltinVizTypes)

function params<T>(type: string, overrides: Partial<T> = {}): T {
  const plugin = getVizPlugin(type) as VizPlugin
  return { ...(initialParams(plugin, sales) as T), ...overrides }
}

/** Synthetic query result. */
function result(
  columns: Array<[string, GenericDataType]>,
  data: Array<Record<string, ResultValue>>,
): QueryResult {
  return {
    colnames: columns.map(([c]) => c),
    coltypes: columns.map(([, t]) => t),
    rowcount: data.length,
    data,
    applied_filters: [],
    rejected_filters: [],
    from_dttm: null,
    to_dttm: null,
    is_cached: false,
    queried_dttm: '2026-06-30T00:00:00Z',
  }
}

const DAY = 86_400_000

describe('big number edge cases', () => {
  it('without metric or time column: empty query and null value', () => {
    const p = params<BigNumberParams>('big_number', { metric: null, show_trend: false })
    expect(buildBigNumberQuery(p, noExtra)[0]).toMatchObject({ metrics: [], row_limit: 1 })
    const vm = transformBigNumberProps(p, [], ctx)
    expect(vm).toMatchObject({ value: null, previous: null, change: null, sentiment: 'neutral' })
    expect(vm.sparkline).toBeNull()
  })

  it('trend without explicit grain defaults to P1D', () => {
    const p = params<BigNumberParams>('big_number', {
      metric: 'count',
      show_trend: true,
      granularity_sqla: 'order_date',
      time_grain_sqla: null,
    })
    expect(buildBigNumberQuery(p, noExtra)[0]).toMatchObject({
      columns: ['order_date'],
      time_grain: 'P1D',
      is_timeseries: true,
    })
  })

  it('validation of trend options', () => {
    const p = params<BigNumberParams>('big_number', {
      metric: 'count',
      show_trend: true,
      granularity_sqla: 'region',
      time_grain_sqla: null,
      compare_lag: 0,
    })
    const controls = validateBigNumber(p, sales).map((e) => e.control)
    expect(controls).toEqual(
      expect.arrayContaining(['granularity_sqla', 'time_grain_sqla', 'compare_lag']),
    )
  })

  it('negative change with increase_is_good=false is positive; too short series has no change', () => {
    const p = params<BigNumberParams>('big_number', {
      metric: 'count',
      show_trend: true,
      show_sparkline: true,
      granularity_sqla: 'order_date',
      compare_lag: 1,
      increase_is_good: false,
    })
    const r = result(
      [
        ['order_date', 2],
        ['count', 0],
      ],
      [
        { order_date: 0, count: 10 },
        { order_date: DAY, count: null },
        { order_date: 2 * DAY, count: 5 },
      ],
    )
    const vm = transformBigNumberProps(p, [r], ctx)
    expect(vm.value).toBe(5)
    expect(vm.previous).toBeNull()
    expect(vm.change).toBeNull()

    const r2 = result(
      r.colnames.map((c, i) => [c, r.coltypes[i]!]),
      [
        { order_date: 0, count: 10 },
        { order_date: DAY, count: 5 },
      ],
    )
    const vm2 = transformBigNumberProps(p, [r2], ctx)
    expect(vm2.change).toBe(-0.5)
    expect(vm2.changeFormatted).toBe('-50.0%')
    expect(vm2.sentiment).toBe('positive')
    expect(vm2.sparkline).not.toBeNull()

    const single = result(
      [
        ['order_date', 2],
        ['count', 0],
      ],
      [{ order_date: 0, count: 3 }],
    )
    expect(transformBigNumberProps(p, [single], ctx)).toMatchObject({ value: 3, previous: null })
    const empty = result(
      [
        ['order_date', 2],
        ['count', 0],
      ],
      [],
    )
    expect(transformBigNumberProps(p, [empty], ctx).value).toBeNull()
  })
})

describe('heatmap edge cases', () => {
  const r = result(
    [
      ['region', 1],
      ['channel', 1],
      ['count', 0],
    ],
    [
      { region: 'EMEA', channel: 'Online', count: 4 },
      { region: 'EMEA', channel: 'Retail', count: 4 },
      { region: 'AMER', channel: 'Online', count: 2 },
      { region: 'AMER', channel: 'Retail', count: 8 },
      { region: 'APAC', channel: 'Online', count: null },
    ],
  )

  it('buildQuery skips unset axes', () => {
    const p = params<HeatmapParams>('heatmap', { x_axis: 'region', y_axis: null, metric: null })
    expect(buildHeatmapQuery(p, noExtra)[0]).toMatchObject({ columns: ['region'], metrics: [] })
  })

  it('normalizes per y, constant groups map to 1, side legend layout', () => {
    const p = params<HeatmapParams>('heatmap', {
      x_axis: 'region',
      y_axis: 'channel',
      metric: 'count',
      normalize_across: 'y',
      legend_position: 'right',
    })
    const option = transformHeatmapProps(p, [r], darkCtx) as {
      xAxis: { data: string[] }
      grid: { right: number; bottom: number }
      visualMap: { orient: string; right: number; top: string }
      series: Array<{ data: number[][]; label: { formatter: (d: unknown) => string } }>
      tooltip: { formatter: (d: unknown) => string }
    }
    expect(option.xAxis.data).toEqual(['AMER', 'EMEA'])
    expect(option.grid).toMatchObject({ right: 70, bottom: 16 })
    expect(option.visualMap).toMatchObject({ orient: 'vertical', right: 0, top: 'middle' })
    // Online: 2..4 → AMER 0, EMEA 1; Retail: 4..8 → AMER 1, EMEA 0
    expect(option.series[0]!.data).toEqual([
      [0, 0, 0, 2],
      [0, 1, 1, 8],
      [1, 0, 1, 4],
      [1, 1, 0, 4],
    ])
    expect(option.tooltip.formatter({ value: [0, 1, 1, 8] })).toBe('AMER · Retail: 8')
    expect(option.series[0]!.label.formatter({ value: [0, 1, 1, 8] })).toBe('8')

    const top = transformHeatmapProps(
      { ...p, legend_position: 'top', normalize_across: 'heatmap', show_legend: false },
      [
        result(
          [
            ['region', 1],
            ['channel', 1],
            ['count', 0],
          ],
          [{ region: 'X', channel: 'Y', count: 3 }],
        ),
      ],
      ctx,
    ) as {
      grid: { top: number }
      series: Array<{ data: number[][] }>
      visualMap: { show: boolean }
    }
    expect(top.grid.top).toBe(16)
    expect(top.visualMap.show).toBe(false)
    expect(top.series[0]!.data).toEqual([[0, 0, 1, 3]])

    const left = transformHeatmapProps(
      { ...p, legend_position: 'left', metric: null },
      [],
      ctx,
    ) as {
      grid: { left: number }
    }
    expect(left.grid.left).toBe(70)
  })
})

describe('pie edge cases', () => {
  const r = result(
    [
      ['product_line', 1],
      ['count', 0],
    ],
    [
      { product_line: 'A', count: 50 },
      { product_line: 'B', count: 30 },
      { product_line: null, count: 'x' },
    ],
  )

  it('buildQuery without metric or groupby', () => {
    const p = params<PieParams>('pie', { metric: null, groupby: null })
    const q = buildPieQuery(p, noExtra)[0]!
    expect(q.columns).toEqual([])
    expect(q.metrics).toEqual([])
    expect(q.orderby).toBeUndefined()
  })

  it('label types, legend positions and tooltip', () => {
    const base = params<PieParams>('pie', { metric: 'count', groupby: 'product_line' })
    const labelOf = (label_type: PieParams['label_type']) => {
      const o = transformPieProps({ ...base, label_type }, [r], ctx) as {
        series: Array<{ label: { formatter: (d: unknown) => string; show: boolean } }>
      }
      return o.series[0]!.label.formatter({ name: 'A', value: 50 })
    }
    expect(labelOf('name')).toBe('A')
    expect(labelOf('value')).toBe('50')
    expect(labelOf('percent')).toBe('62.5%')
    expect(labelOf('name_value')).toBe('A: 50')
    expect(labelOf('name_percent')).toBe('A: 62.5%')
    expect(labelOf('none')).toBe('')

    const bottom = transformPieProps(
      { ...base, legend_position: 'bottom', donut: false, rose_type: 'radius' },
      [r],
      darkCtx,
    ) as {
      series: Array<{ center: string[]; radius: unknown[]; roseType: string; data: unknown[] }>
      tooltip: { formatter: (d: unknown) => string }
    }
    expect(bottom.series[0]).toMatchObject({
      center: ['50%', '44%'],
      radius: [0, '60%'],
      roseType: 'radius',
    })
    expect(bottom.series[0]!.data).toContainEqual({ name: '∅', value: 0 })
    expect(bottom.tooltip.formatter({ name: '<b>', value: 30 })).toBe('&lt;b&gt;: 30 (37,5 %)')

    const noLegend = transformPieProps({ ...base, show_legend: false }, [], ctx) as {
      series: Array<{ radius: unknown[]; center: string[] }>
      tooltip: { formatter: (d: unknown) => string }
    }
    expect(noLegend.series[0]!.center).toEqual(['50%', '52%'])
    expect(noLegend.tooltip.formatter({ name: 'x', value: 0 })).toBe('x: 0 (0.0%)')
  })
})

describe('scatter edge cases', () => {
  it('without size metric and series: one series named after y, constant symbol size', () => {
    const p = params<ScatterParams>('scatter', {
      x_metric: 'count',
      y_metric: 'total_revenue',
      size_metric: null,
      entity: 'country',
      series: null,
      log_x: true,
      x_axis_title: 'X',
    })
    expect(buildScatterQuery(p, noExtra)[0]!.columns).toEqual(['country'])
    const r = result(
      [
        ['country', 1],
        ['count', 0],
        ['total_revenue', 0],
      ],
      [
        { country: 'Spain', count: 3, total_revenue: 10 },
        { country: 'France', count: null, total_revenue: 4 },
      ],
    )
    const o = transformScatterProps(p, [r], ctx) as {
      xAxis: { type: string; name: string }
      yAxis: { type: string; name: string }
      series: Array<{ name: string; data: unknown[]; symbolSize: (v: unknown) => number }>
      tooltip: { formatter: (d: unknown) => string }
      legend: { show: boolean }
    }
    expect(o.xAxis).toMatchObject({ type: 'log', name: 'X' })
    expect(o.yAxis).toMatchObject({ type: 'value', name: 'total_revenue' })
    expect(o.series.map((s) => s.name)).toEqual(['total_revenue'])
    expect(o.series[0]!.data).toHaveLength(1)
    expect(o.series[0]!.symbolSize([3, 10, null])).toBe((p.min_symbol_size + p.max_symbol_size) / 2)
    expect(o.tooltip.formatter({ name: 'Spain', value: [3, 10, null] })).toBe(
      'Spain<br/>count: 3<br/>total_revenue: 10',
    )
    expect(o.legend.show).toBe(false)
  })

  it('validation: duplicate x/y labels, missing entity', () => {
    const p = params<ScatterParams>('scatter', {
      x_metric: 'count',
      y_metric: 'count',
      entity: null,
    })
    const controls = validateScatter(p, sales).map((e) => e.control)
    expect(controls).toEqual(expect.arrayContaining(['y_metric', 'entity']))
  })
})

describe('pivot / table / line edge cases', () => {
  it('pivot: overlapping rows/columns are invalid; no metrics → empty metric list', () => {
    const p = params<PivotParams>('pivot_table', {
      groupbyRows: ['region'],
      groupbyColumns: ['region'],
      metrics: [],
    })
    expect(validatePivot(p, sales).map((e) => e.control)).toEqual(
      expect.arrayContaining(['groupbyColumns', 'metrics']),
    )
    const qs = buildPivotQuery({ ...p, groupbyColumns: ['channel'] }, noExtra)
    expect(qs.map((q) => q.columns)).toEqual([['region', 'channel'], ['region'], ['channel'], []])
  })

  it('table: raw mode ignores order by on unknown columns and totals', () => {
    const p = params<TableParams>('table', {
      query_mode: 'raw',
      all_columns: ['region', 'revenue'],
      orderby: [
        ['revenue', false],
        ['nope', true],
      ],
      server_pagination: false,
      show_totals: true,
    })
    const [q] = buildTableQuery(p, noExtra)
    expect(q!.orderby).toEqual([['revenue', false]])
    const r = result(
      [
        ['region', 1],
        ['revenue', 0],
      ],
      [{ region: 'EMEA', revenue: 1 }],
    )
    const vm = transformTableProps(p, [r, r])
    expect(vm.totals).toBeNull()
    expect(vm.columns.map((c) => [c.isMetric, c.align, c.numberFormat])).toEqual([
      [false, 'left', p.number_format ?? 'SMART_NUMBER'],
      [false, 'right', p.number_format ?? 'SMART_NUMBER'],
    ])
    expect(transformTableProps(p, []).columns).toEqual([])
  })

  it('table: conditional formatting operators', () => {
    const rules = [
      { column: 'a', operator: '>' as const, value: 10, color: 'g' },
      { column: 'a', operator: '<' as const, value: 0, color: 'r' },
      { column: 'a', operator: '>=' as const, value: 5, color: 'y' },
      { column: 'a', operator: '<=' as const, value: 1, color: 'o' },
      { column: 'a', operator: '==' as const, value: 3, color: 'b' },
    ]
    expect(conditionalColor(rules, 'a', 11)).toBe('g')
    expect(conditionalColor(rules, 'a', -1)).toBe('r')
    expect(conditionalColor(rules, 'a', 5)).toBe('y')
    expect(conditionalColor(rules, 'a', 1)).toBe('o')
    expect(conditionalColor(rules, 'a', 3)).toBe('b')
    expect(conditionalColor(rules, 'a', 4)).toBeNull()
    expect(conditionalColor(rules, 'b', 11)).toBeNull()
    expect(conditionalColor(rules, 'a', 'x')).toBeNull()
  })

  it('line: step series, markers, axis titles', () => {
    const p = params<LineParams>('line', {
      x_axis: 'region',
      metrics: ['count'],
      series_type: 'step',
      stack: 'none',
      x_axis_title: 'Region',
      y_axis_title: 'Orders',
    })
    const r = result(
      [
        ['region', 1],
        ['count', 0],
      ],
      [
        { region: 'EMEA', count: 1 },
        { region: 'AMER', count: 2 },
      ],
    )
    const o = transformLineProps(p, [r], ctx) as {
      xAxis: { name: string }
      yAxis: { name: string; max?: number }
      series: Array<{ step: string; smooth: boolean; stack?: string }>
    }
    expect(o.xAxis.name).toBe('Region')
    expect(o.yAxis.name).toBe('Orders')
    expect(o.yAxis.max).toBeUndefined()
    expect(o.series[0]).toMatchObject({ step: 'middle', smooth: false })
    expect(o.series[0]!.stack).toBeUndefined()
  })
})

describe('saved metric names and formats (verbose_name, d3format)', () => {
  const meta = defaultTransformContext({
    locale: 'de',
    metrics: {
      total_revenue: { label: 'Total revenue', format: '€,.2f' },
      count: { label: 'Count', format: ',d' },
    },
  })
  const r = result(
    [
      ['region', 1],
      ['total_revenue', 0],
      ['count', 0],
    ],
    [
      { region: 'EMEA', total_revenue: 1528442.5, count: 1680 },
      { region: null, total_revenue: 10, count: 1 },
    ],
  )

  it('format rule: explicit chart format > saved d3format > SMART_NUMBER', () => {
    expect(metricFormat('total_revenue', 'SMART_NUMBER', meta)).toBe('€,.2f')
    expect(metricFormat('total_revenue', ',.2f', meta)).toBe(',.2f')
    expect(metricFormat('SUM(x)', 'SMART_NUMBER', meta)).toBe('SMART_NUMBER')
    expect(metricDisplayName('total_revenue', meta)).toBe('Total revenue')
    expect(metricDisplayName('SUM(x)', meta)).toBe('SUM(x)')
  })

  it('table: verbose headers, metric formats, column override wins', () => {
    const p = params<TableParams>('table', {
      groupby: ['region'],
      metrics: ['total_revenue', 'count'],
      column_formats: { count: '.1%' },
    })
    const vm = transformTableProps(p, [r], meta)
    expect(vm.columns.map((c) => [c.label, c.numberFormat])).toEqual([
      ['region', 'SMART_NUMBER'],
      ['Total revenue', '€,.2f'],
      ['Count', '.1%'],
    ])
  })

  it('bar: legend names, per-series tooltip format, shared axis format only if equal', () => {
    const p = params<BarParams>('bar', {
      x_axis: 'region',
      metrics: ['total_revenue', 'count'],
    })
    const o = transformBarProps(p, [r], meta) as {
      series: Array<{ name: string; tooltip: { valueFormatter: (v: number) => string } }>
      yAxis: { axisLabel: { formatter: (v: number) => string } }
    }
    expect(o.series.map((s) => s.name)).toEqual(['Total revenue', 'Count'])
    expect(o.series[0]!.tooltip.valueFormatter(1528442.5)).toBe('1.528.442,50\u00a0€')
    expect(o.series[1]!.tooltip.valueFormatter(1680)).toBe('1.680')
    // different formats → the chart format on the axis
    expect(o.yAxis.axisLabel.formatter(1500000)).toBe('1,5\u00a0Mio.')
    const single = transformBarProps({ ...p, metrics: ['total_revenue'] }, [r], meta) as {
      yAxis: { axisLabel: { formatter: (v: number) => string } }
    }
    // one metric: its currency on the axis, large ticks compact
    expect(single.yAxis.axisLabel.formatter(1500000)).toBe('1,5\u00a0Mio.\u00a0€')
    expect(single.yAxis.axisLabel.formatter(500)).toBe('500\u00a0€')
  })

  it('pie, big number, heatmap, scatter and pivot use the saved metric', () => {
    const pie = transformPieProps(
      params<PieParams>('pie', { groupby: 'region', metric: 'total_revenue', label_type: 'value' }),
      [r],
      meta,
      300,
    ) as {
      series: Array<{
        name: string
        label: { formatter: (d: unknown) => string; width: number; overflow: string }
      }>
    }
    expect(pie.series[0]!.name).toBe('Total revenue')
    expect(pie.series[0]!.label.formatter({ name: 'EMEA', value: 10 })).toBe('10,00\u00a0€')
    expect(pie.series[0]!.label).toMatchObject({ overflow: 'break', width: 64 })

    const big = transformBigNumberProps(
      params<BigNumberParams>('big_number', { metric: 'count', show_trend: false }),
      [result([['count', 0]], [{ count: 5000 }])],
      meta,
    )
    expect(big.formatted).toBe('5.000')

    const heat = transformHeatmapProps(
      params<HeatmapParams>('heatmap', {
        x_axis: 'region',
        y_axis: 'region',
        metric: 'count',
        normalize_across: 'heatmap',
      }),
      [r],
      meta,
    ) as { series: Array<{ name: string }>; visualMap: { text: string[] } }
    expect(heat.series[0]!.name).toBe('Count')
    expect(heat.visualMap.text).toEqual(['1.680', '1'])
    const perRow = transformHeatmapProps(
      params<HeatmapParams>('heatmap', {
        x_axis: 'region',
        y_axis: 'region',
        metric: 'count',
        normalize_across: 'x',
      }),
      [r],
      meta,
    ) as { visualMap: { text: string[] } }
    expect(perRow.visualMap.text).toEqual(['High', 'Low'])

    const scatter = transformScatterProps(
      params<ScatterParams>('scatter', {
        x_metric: 'count',
        y_metric: 'total_revenue',
        entity: 'region',
        series: null,
      }),
      [r],
      meta,
    ) as {
      xAxis: { name: string }
      yAxis: { name: string; axisLabel: { formatter: (v: number) => string } }
    }
    expect([scatter.xAxis.name, scatter.yAxis.name]).toEqual(['Count', 'Total revenue'])
    expect(scatter.yAxis.axisLabel.formatter(10)).toBe('10\u00a0€')
  })
})
