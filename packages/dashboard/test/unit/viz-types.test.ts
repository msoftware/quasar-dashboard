import { beforeAll, describe, expect, it } from 'vitest'
import { createDb, executeQuery, seedTables } from '@jentsch/mock-backend'
import type {
  BarParams,
  ChartParams,
  Dataset,
  HeatmapParams,
  LineParams,
  PieParams,
  PivotParams,
  QueryResult,
  ScatterParams,
  VizPlugin,
} from '../../src/types'
import { registerBuiltinVizTypes } from '../../src/viz/builtins'
import { getVizPlugin } from '../../src/viz/registry'
import { initialParams } from '../../src/viz/shared/params'
import { defaultTransformContext } from '../../src/viz/shared/chart-options'
import { transformBarProps } from '../../src/viz/bar'
import { transformLineProps } from '../../src/viz/line'
import { transformPieProps } from '../../src/viz/pie'
import { transformScatterProps } from '../../src/viz/scatter'
import { transformHeatmapProps } from '../../src/viz/heatmap'
import { buildPivot, pivotGroupings } from '../../src/utils/pivot'
import { expandSeries, pivotXY } from '../../src/viz/shared/xy'

const db = createDb()
const tables = seedTables()
const sales = tables.datasets.find((d) => d.table_name === 'sales') as Dataset
const ctx = defaultTransformContext({ locale: 'en' })
const chartParams = (id: number) => tables.charts.find((c) => c.id === id)!.params

beforeAll(registerBuiltinVizTypes)

function run(plugin: VizPlugin, params: ChartParams): QueryResult[] {
  return plugin
    .buildQuery(params, { filters: [] })
    .map((q) => executeQuery(sales, db.rows(sales.id), q, db.now()))
}

describe('bar / line (U-17)', () => {
  it('buildQuery – categorical vs. time series, series limit', () => {
    const bar = getVizPlugin('bar')!
    const p = { ...initialParams(bar, sales), x_axis: 'region', metrics: ['total_revenue'] }
    expect(bar.buildQuery(p, { filters: [] })).toMatchSnapshot()
    const ts = {
      ...p,
      x_axis: 'order_date',
      series: 'product_line',
      series_limit: 3,
      time_grain_sqla: 'P1M',
    }
    expect(bar.buildQuery(ts, { filters: [] })[0]).toMatchObject({
      columns: ['order_date', 'product_line'],
      orderby: [['order_date', true]],
      series_limit: 3,
      is_timeseries: true,
      time_grain: 'P1M',
    })
  })

  it('transformProps – pivots series, stacks, 100 %, horizontal', () => {
    const line = getVizPlugin('line')!
    const p = chartParams(2)
    const option = transformLineProps(p as LineParams, run(line, p), ctx) as {
      xAxis: { data: string[] }
      series: Array<{ name: string; data: Array<number | null>; smooth: boolean }>
    }
    expect(option.xAxis.data).toHaveLength(25)
    expect(option.xAxis.data[0]).toBe('Jun 2024')
    expect(option.series.map((s) => s.name)).toEqual(['AMER', 'APAC', 'EMEA', 'LATAM'])
    expect(option.series[0]?.smooth).toBe(true)
    expect(option).toMatchSnapshot()

    const bar = getVizPlugin('bar')!
    const bp = {
      ...chartParams(2),
      viz_type: 'bar',
      orientation: 'horizontal',
      stack: 'expand',
      show_value: false,
    } as BarParams
    const barOption = transformBarProps(bp, run(bar, bp), ctx) as {
      xAxis: { type: string; max?: number }
      series: Array<{ stack?: string; data: Array<number | null> }>
    }
    expect(barOption.xAxis).toMatchObject({ type: 'value', max: 1 })
    expect(barOption.series.every((s) => s.stack === 'total')).toBe(true)
    const shares = barOption.series.reduce((sum, s) => sum + (s.data[5] ?? 0), 0)
    expect(shares).toBeCloseTo(1, 6)
  })

  it('line: null handling zero fills gaps', () => {
    const line = getVizPlugin('line')!
    const p = { ...chartParams(2), null_handling: 'zero' } as LineParams
    const results = run(line, p).map((r) => ({ ...r, data: r.data.filter((_, i) => i !== 3) }))
    const option = transformLineProps(p, results, ctx) as {
      series: Array<{ data: Array<number | null> }>
    }
    expect(option.series.flatMap((s) => s.data).includes(null)).toBe(false)
  })

  it('pivotXY fills gaps with null; expandSeries normalizes per category', () => {
    const result = executeQuery(
      sales,
      db.rows(1),
      { columns: ['region', 'channel'], metrics: ['count'], filters: [] },
      db.now(),
    )
    const p = {
      ...initialParams(getVizPlugin('bar')!, sales),
      x_axis: 'region',
      series: 'channel',
      metrics: ['count'],
    } as BarParams
    const { categories, series } = pivotXY(p, result, ctx)
    expect(categories).toEqual(['AMER', 'APAC', 'EMEA', 'LATAM'])
    expect(series.map((s) => s.name)).toEqual(['Online', 'Partner', 'Retail', '∅'])
    const expanded = expandSeries(series)
    expect(expanded.reduce((s, x) => s + (x.data[0] ?? 0), 0)).toBeCloseTo(1, 9)
  })

  it('pivotXY with several metrics: series values sorted (NULL last), metrics in configured order', () => {
    const metrics = ['total_revenue', 'avg_order_value']
    const result = executeQuery(
      sales,
      db.rows(1),
      { columns: ['region', 'channel'], metrics, filters: [] },
      db.now(),
    )
    const p = {
      ...initialParams(getVizPlugin('bar')!, sales),
      x_axis: 'region',
      series: 'channel',
      metrics,
    } as BarParams
    expect(pivotXY(p, result, ctx).series.map((s) => s.name)).toEqual([
      'Online · total_revenue',
      'Online · avg_order_value',
      'Partner · total_revenue',
      'Partner · avg_order_value',
      'Retail · total_revenue',
      'Retail · avg_order_value',
      '∅ · total_revenue',
      '∅ · avg_order_value',
    ])
  })
})

describe('pie / scatter / heatmap (U-18, U-19)', () => {
  it('pie: orderby from sort_desc, others grouping, labels', () => {
    const pie = getVizPlugin('pie')!
    const p = chartParams(3) as PieParams
    expect(pie.buildQuery({ ...p, sort_desc: false }, { filters: [] })[0]?.orderby).toEqual([
      ['total_revenue', true],
    ])
    const option = transformPieProps({ ...p, others_threshold: 4 }, run(pie, p), ctx) as {
      series: Array<{ data: Array<{ name: string; value: number }>; radius: string[] }>
    }
    const data = option.series[0]!.data
    expect(data).toHaveLength(4)
    expect(data[3]?.name).toBe('Others')
    expect(option.series[0]?.radius).toEqual(['40%', '60%'])
    expect(transformPieProps(p, run(pie, p), ctx)).toMatchSnapshot()
  })

  it('scatter: points per entity and series, symbol sizes from the size metric', () => {
    const scatter = getVizPlugin('scatter')!
    const p = chartParams(6) as ScatterParams
    const option = transformScatterProps(p, run(scatter, p), ctx) as {
      series: Array<{
        name: string
        data: Array<{ name: string; value: [number, number, number | null] }>
        symbolSize: (v: [number, number, number | null]) => number
      }>
    }
    expect(option.series.map((s) => s.name)).toEqual(['AMER', 'APAC', 'EMEA', 'LATAM'])
    expect(option.series.flatMap((s) => s.data)).toHaveLength(15)
    const sizes = option.series.flatMap((s) => s.data.map((d) => s.symbolSize(d.value)))
    expect(Math.min(...sizes)).toBe(8)
    expect(Math.max(...sizes)).toBe(40)
    expect(scatter.validate({ ...p, y_metric: p.x_metric }, sales)[0]?.messageKey).toBe(
      'validation.duplicateLabel',
    )
  })

  it('scatter tooltips escape HTML from data', () => {
    const scatter = getVizPlugin('scatter')!
    const p = chartParams(6) as ScatterParams
    const option = transformScatterProps(p, run(scatter, p), ctx) as {
      tooltip: {
        formatter: (d: { name: string; value: [number, number, number | null] }) => string
      }
    }
    const html = option.tooltip.formatter({
      name: '<img src=x onerror=alert(1)>',
      value: [1, 2, 3],
    })
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img')
  })

  it('heatmap: normalization across heatmap / x', () => {
    const heat = getVizPlugin('heatmap')!
    const p = chartParams(7) as HeatmapParams
    const opt = (normalize: HeatmapParams['normalize_across']) =>
      transformHeatmapProps({ ...p, normalize_across: normalize }, run(heat, p), ctx) as {
        xAxis: { data: string[] }
        yAxis: { data: string[] }
        series: Array<{ data: Array<[number, number, number, number]> }>
      }
    const whole = opt('heatmap')
    expect(whole.xAxis.data).toHaveLength(6)
    expect(whole.yAxis.data).toEqual(['AMER', 'APAC', 'EMEA', 'LATAM'])
    const values = whole.series[0]!.data
    expect(Math.max(...values.map((d) => d[2]))).toBe(1)
    expect(Math.min(...values.map((d) => d[2]))).toBe(0)
    const perX = opt('x').series[0]!.data
    for (let x = 0; x < 6; x += 1) {
      expect(Math.max(...perX.filter((d) => d[0] === x).map((d) => d[2]))).toBe(1)
    }
    expect(whole).toMatchSnapshot()
  })
})

describe('pivot table (U-20)', () => {
  const pivot = () => getVizPlugin('pivot_table')!
  const labels = { total: 'Total', subtotal: 'Subtotal', format: (v: unknown) => String(v ?? '∅') }

  it('builds Q0 rows∪cols, Q1 rows, Q2 cols, Q3 total (+ subtotal groupings)', () => {
    const p = chartParams(8) as PivotParams
    expect(
      pivot()
        .buildQuery(p, { filters: [] })
        .map((q) => q.columns),
    ).toEqual([['region', 'channel'], ['region'], ['channel'], []])
    const deep = { ...p, groupbyRows: ['region', 'country'], row_subtotals: true }
    expect(pivotGroupings(deep)).toEqual([
      { rows: 2, cols: 1 },
      { rows: 2, cols: 0 },
      { rows: 0, cols: 1 },
      { rows: 0, cols: 0 },
      { rows: 1, cols: 1 },
      { rows: 1, cols: 0 },
    ])
  })

  it('reshapes with backend totals that are correct for AVG', () => {
    const p = { ...(chartParams(8) as PivotParams), metrics: ['avg_order_value'] }
    const model = buildPivot(p, run(pivot(), p), labels)
    expect(model.headerRows[0]!.map((h) => h.label)).toEqual([
      'Online',
      'Partner',
      'Retail',
      '∅',
      'Total',
    ])
    expect(model.rows.map((r) => r.headers[0]?.label)).toEqual([
      'AMER',
      'APAC',
      'EMEA',
      'LATAM',
      'Total',
    ])
    const grand = model.rows.at(-1)!.cells.at(-1)!
    const revenues = db.rows(1).map((r) => r.revenue as number)
    expect(grand.value).toBeCloseTo(revenues.reduce((a, b) => a + b, 0) / revenues.length, 6)
    // the mean of the row averages differs from the true average → backend totals are used
    const rowTotals = model.rows.slice(0, 4).map((r) => r.cells.at(-1)!.value!)
    expect(Math.abs(rowTotals.reduce((a, b) => a + b, 0) / 4 - grand.value!)).toBeGreaterThan(0.001)
    expect(model).toMatchSnapshot()
  })

  it('renders subtotals with metrics in rows', () => {
    const p: PivotParams = {
      ...(chartParams(8) as PivotParams),
      groupbyRows: ['region', 'channel'],
      groupbyColumns: [],
      row_subtotals: true,
      metrics: ['count', 'total_revenue'],
      metrics_layout: 'ROWS',
    }
    const model = buildPivot(p, run(pivot(), p), labels)
    expect(model.rows.filter((r) => r.kind === 'subtotal')).toHaveLength(8) // 4 regions × 2 metrics
    expect(model.rowHeaderCount).toBe(3)
    const firstSubtotal = model.rows.find((r) => r.kind === 'subtotal')!
    expect(firstSubtotal.headers.map((h) => (h.show ? h.label : ''))).toEqual([
      '',
      'Subtotal',
      'count',
    ])
    const amerCounts = model.rows.filter(
      (r) =>
        r.kind === 'value' &&
        r.headers[2]?.label === 'count' &&
        model.rows.indexOf(r) < model.rows.indexOf(firstSubtotal),
    )
    const sum = amerCounts.reduce((s, r) => s + (r.cells[0]?.value ?? 0), 0)
    expect(firstSubtotal.cells[0]?.value).toBe(sum)
  })
})
