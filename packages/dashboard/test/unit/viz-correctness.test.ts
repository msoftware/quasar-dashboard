import { beforeAll, describe, expect, it } from 'vitest'
import { seedTables } from '@jentsch/mock-backend'
import type {
  AdhocMetric,
  BarParams,
  BigNumberParams,
  Dataset,
  GenericDataType,
  HeatmapParams,
  PieParams,
  QueryResult,
  ResultValue,
  VizPlugin,
} from '../../src/types'
import { dateFormatForGrain, dateFormatTooCoarse, NULL_LABEL } from '../../src/utils/format'
import { registerBuiltinVizTypes } from '../../src/viz/builtins'
import { buildBigNumberQuery } from '../../src/viz/big_number/buildQuery'
import { transformBigNumberProps } from '../../src/viz/big_number/transformProps'
import { transformHeatmapProps } from '../../src/viz/heatmap/transformProps'
import { buildPieQuery } from '../../src/viz/pie/buildQuery'
import { transformPieProps } from '../../src/viz/pie/transformProps'
import { getVizPlugin } from '../../src/viz/registry'
import {
  defaultTransformContext,
  isAdditiveMetric,
  metricMetaOf,
} from '../../src/viz/shared/chart-options'
import { initialParams, panelTargets, withPanelEntry } from '../../src/viz/shared/params'
import { compareRawValues, pivotXY, valueFormatter } from '../../src/viz/shared/xy'

/** Regression tests for the viz review of October 2026 (values that were silently wrong). */

const sales = seedTables().datasets.find((d) => d.table_name === 'sales') as Dataset
const ctx = { ...defaultTransformContext({ locale: 'en' }), metrics: metricMetaOf(sales) }
const noExtra = { filters: [] }
const DAY = 86_400_000
const JUNE_1 = Date.UTC(2026, 5, 1)

beforeAll(registerBuiltinVizTypes)

function params<T>(type: string, overrides: Partial<T> = {}): T {
  const plugin = getVizPlugin(type) as VizPlugin
  return { ...(initialParams(plugin, sales) as T), ...overrides }
}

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

const adhoc = (aggregate: AdhocMetric['aggregate']): AdhocMetric => ({
  expressionType: 'SIMPLE',
  aggregate,
  column: { column_name: 'revenue' },
  label: `${aggregate}(revenue)`,
  hasCustomLabel: false,
  optionName: `m_${aggregate}`,
})

describe('x categories are keyed by the raw value', () => {
  const days = result(
    [
      ['order_date', 2],
      ['count', 0],
    ],
    [
      { order_date: JUNE_1, count: 10 },
      { order_date: JUNE_1 + DAY, count: 20 },
      { order_date: JUNE_1 + 2 * DAY, count: 30 },
    ],
  )

  it('days with a month format stay three bars instead of one overwritten bar', () => {
    const p = params<BarParams>('bar', {
      x_axis: 'order_date',
      metrics: ['count'],
      time_grain_sqla: 'P1D',
      date_format: '%b %Y',
    })
    const { categories, series } = pivotXY(p, days, ctx)
    expect(categories).toEqual(['Jun 2026', 'Jun 2026', 'Jun 2026'])
    expect(series[0]!.data).toEqual([10, 20, 30])
  })

  it('seconds get their own default label', () => {
    expect(dateFormatForGrain('PT1S')).toBe('%Y-%m-%d %H:%M:%S')
    const p = params<BarParams>('bar', {
      x_axis: 'order_date',
      metrics: ['count'],
      time_grain_sqla: 'PT1S',
    })
    const seconds = result(
      [
        ['order_date', 2],
        ['count', 0],
      ],
      [
        { order_date: JUNE_1 + 1000, count: 1 },
        { order_date: JUNE_1 + 2000, count: 2 },
      ],
    )
    expect(pivotXY(p, seconds, ctx).categories).toEqual([
      '2026-06-01 00:00:01',
      '2026-06-01 00:00:02',
    ])
  })

  it('heatmap: equal labels stay separate cells; axes sorted numerically, NULL last', () => {
    const p = params<HeatmapParams>('heatmap', {
      x_axis: 'order_date',
      y_axis: 'quantity',
      metric: 'count',
      time_grain_sqla: 'P1D',
      date_format: '%Y',
      normalize_across: 'heatmap',
    })
    const option = transformHeatmapProps(
      p,
      [
        result(
          [
            ['order_date', 2],
            ['quantity', 0],
            ['count', 0],
          ],
          [
            { order_date: JUNE_1 + DAY, quantity: 10, count: 4 },
            { order_date: JUNE_1, quantity: 2, count: 1 },
            { order_date: JUNE_1, quantity: null, count: 2 },
            { order_date: JUNE_1, quantity: 10, count: 3 },
          ],
        ),
      ],
      ctx,
    ) as {
      xAxis: { data: string[] }
      yAxis: { data: string[] }
      series: Array<{ data: number[][] }>
    }
    expect(option.xAxis.data).toEqual(['2026', '2026'])
    expect(option.yAxis.data).toEqual(['2', '10', NULL_LABEL])
    expect(option.series[0]!.data.map((c) => [c[0], c[1], c[3]])).toEqual([
      [0, 0, 1],
      [0, 1, 3],
      [0, 2, 2],
      [1, 1, 4],
    ])
  })

  it('compareRawValues: numbers numerically, text naturally, NULL last', () => {
    const values: ResultValue[] = [10, null, 2, 'b10', 'b2']
    expect([...values].sort((a, b) => compareRawValues(a, b, 'en'))).toEqual([
      2,
      10,
      'b2',
      'b10',
      null,
    ])
  })
})

describe('date format coarser than the time grain', () => {
  it('detects formats that cannot tell the periods apart', () => {
    expect(dateFormatTooCoarse('%b %Y', 'P1D')).toBe(true)
    expect(dateFormatTooCoarse('%Y', 'P1M')).toBe(true)
    expect(dateFormatTooCoarse('%d.%m.%Y %H:%M', 'PT1S')).toBe(true)
    expect(dateFormatTooCoarse('%Y-%m-%d', 'P1W')).toBe(false)
    expect(dateFormatTooCoarse('%b %Y', 'P3M')).toBe(false)
    expect(dateFormatTooCoarse('%Y-%m-%d %H:%M:%S', 'PT1S')).toBe(false)
    expect(dateFormatTooCoarse('smart_date', 'PT1S')).toBe(false)
    expect(dateFormatTooCoarse('%Y', null)).toBe(false)
  })

  it('the date format control warns (non-blocking)', () => {
    const plugin = getVizPlugin('line') as VizPlugin
    const control = plugin.controlPanel
      .flatMap((s) => s.controls)
      .find((c) => c.name === 'date_format')!
    const p = params<BarParams>('line', { time_grain_sqla: 'P1D' })
    expect(control.warningWhen?.({ ...p, date_format: '%b %Y' })).toBe(
      'explore.dateFormatTooCoarse',
    )
    expect(control.warningWhen?.({ ...p, date_format: '%Y-%m-%d' })).toBeNull()
    expect(plugin.validate?.({ ...p, date_format: '%b %Y' }, sales) ?? []).toEqual(
      plugin.validate?.({ ...p, date_format: '%Y-%m-%d' }, sales) ?? [],
    )
  })
})

describe('big number trend keeps the latest periods', () => {
  it('queries newest first, so row_limit cuts off the oldest periods', () => {
    const p = params<BigNumberParams>('big_number', {
      metric: 'count',
      show_trend: true,
      granularity_sqla: 'order_date',
      time_grain_sqla: 'P1D',
      row_limit: 2,
    })
    expect(buildBigNumberQuery(p, noExtra)[0]).toMatchObject({
      orderby: [['order_date', false]],
      row_limit: 2,
    })
  })

  it('sorts the points ascending: value is the newest, previous the one before', () => {
    const p = params<BigNumberParams>('big_number', {
      metric: 'count',
      show_trend: true,
      granularity_sqla: 'order_date',
      compare_lag: 1,
    })
    const vm = transformBigNumberProps(
      p,
      [
        result(
          [
            ['order_date', 2],
            ['count', 0],
          ],
          [
            { order_date: JUNE_1 + 2 * DAY, count: 30 },
            { order_date: JUNE_1 + DAY, count: 20 },
            { order_date: JUNE_1, count: 10 },
          ],
        ),
      ],
      ctx,
    )
    expect(vm.value).toBe(30)
    expect(vm.previous).toBe(20)
    expect(vm.change).toBeCloseTo(0.5)
  })
})

describe('pie: "Others" and percentages refer to the whole', () => {
  const top = (label: string) =>
    result(
      [
        ['product_line', 1],
        [label, 0],
      ],
      [
        { product_line: 'A', [label]: 50 },
        { product_line: 'B', [label]: 30 },
      ],
    )
  const total = (label: string, value: number) => result([[label, 0]], [{ [label]: value }])
  type PieOption = { series: Array<{ data: Array<{ name: string; value: number }> }> }

  it('buildQuery adds a grand total query (no group-by, one row)', () => {
    const p = params<PieParams>('pie', { groupby: 'product_line', metric: 'total_revenue' })
    const queries = buildPieQuery(p, noExtra)
    expect(queries).toHaveLength(2)
    expect(queries[1]).toMatchObject({ columns: [], metrics: ['total_revenue'], row_limit: 1 })
    expect(buildPieQuery({ ...p, groupby: null }, noExtra)).toHaveLength(1)
  })

  it('cut off slices of an additive metric go to "Others"', () => {
    const p = params<PieParams>('pie', {
      groupby: 'product_line',
      metric: 'total_revenue',
      row_limit: 2,
      label_type: 'name_percent',
    })
    const option = transformPieProps(
      p,
      [top('total_revenue'), total('total_revenue', 100)],
      ctx,
    ) as PieOption
    expect(option.series[0]!.data).toEqual([
      { name: 'A', value: 50 },
      { name: 'B', value: 30 },
      { name: 'Others', value: 20 },
    ])
  })

  it('with others_threshold the remainder is added to the merged slices', () => {
    const p = params<PieParams>('pie', {
      groupby: 'product_line',
      metric: 'total_revenue',
      row_limit: 2,
      others_threshold: 2,
    })
    const option = transformPieProps(
      p,
      [top('total_revenue'), total('total_revenue', 100)],
      ctx,
    ) as PieOption
    expect(option.series[0]!.data).toEqual([
      { name: 'A', value: 50 },
      { name: 'Others', value: 50 },
    ])
  })

  it('no remainder when nothing was cut off or the metric is not additive', () => {
    const complete = params<PieParams>('pie', {
      groupby: 'product_line',
      metric: 'total_revenue',
      row_limit: 25,
    })
    expect(
      (
        transformPieProps(
          complete,
          [top('total_revenue'), total('total_revenue', 100)],
          ctx,
        ) as PieOption
      ).series[0]!.data,
    ).toHaveLength(2)
    const avg = { ...complete, metric: 'avg_order_value', row_limit: 2 }
    expect(
      (
        transformPieProps(
          avg,
          [top('avg_order_value'), total('avg_order_value', 45)],
          ctx,
        ) as PieOption
      ).series[0]!.data,
    ).toHaveLength(2)
  })

  it('additive metrics: SUM and COUNT, saved metrics by their expression', () => {
    expect(isAdditiveMetric(adhoc('SUM'), ctx)).toBe(true)
    expect(isAdditiveMetric(adhoc('COUNT'), ctx)).toBe(true)
    expect(isAdditiveMetric(adhoc('AVG'), ctx)).toBe(false)
    expect(isAdditiveMetric(adhoc('COUNT_DISTINCT'), ctx)).toBe(false)
    expect(isAdditiveMetric('count', ctx)).toBe(true)
    expect(isAdditiveMetric('total_revenue', ctx)).toBe(true)
    expect(isAdditiveMetric('avg_order_value', ctx)).toBe(false)
    expect(isAdditiveMetric('unknown', ctx)).toBe(false)
    const meta = metricMetaOf({
      ...sales,
      metrics: [
        { ...sales.metrics[0]!, metric_name: 'd', expression: 'COUNT(DISTINCT customer)' },
        { ...sales.metrics[0]!, metric_name: 'r', expression: 'SUM(a) / SUM(b)' },
      ],
    })
    expect(meta.d!.additive).toBe(false)
    expect(meta.r!.additive).toBe(false)
  })
})

describe('manual test run 2026-10: findings', () => {
  it('D-266: tooltips show the full value like the table, axes stay short', () => {
    const p = { number_format: 'SMART_NUMBER', metrics: ['SUM(quantity)'] }
    expect(valueFormatter(p, ctx, false, 'SUM(quantity)')(7884)).toBe('7,884')
    expect(valueFormatter(p, ctx, false, 'SUM(quantity)')(705340.4)).toBe('705,340.4')
    expect(valueFormatter(p, ctx, false)(705340.4)).toMatch(/K$/)
  })

  it('D-065: rows and columns of a pivot table must differ, with a specific message', () => {
    const pivot = getVizPlugin('pivot_table')!
    const p = {
      ...initialParams(pivot, sales),
      groupbyRows: ['region'],
      groupbyColumns: ['region'],
      metrics: ['count'],
    }
    expect(pivot.validate(p, sales).map((e) => e.messageKey)).toContain('validation.rowsAndColumns')
  })

  it('D-390: panel entries go to the matching data controls', () => {
    const bar = getVizPlugin('bar')!
    const params = initialParams(bar, sales)
    const region = sales.columns.find((c) => c.column_name === 'region')!
    const metricTargets = panelTargets(bar, params, sales, { metric: 'count' }).map((c) => c.name)
    expect(metricTargets).toEqual(['metrics'])
    const columnTargets = panelTargets(bar, params, sales, { column: region }).map((c) => c.name)
    expect(columnTargets).toEqual(expect.arrayContaining(['x_axis', 'metrics']))
    const metrics = bar.controlPanel.flatMap((s) => s.controls).find((c) => c.name === 'metrics')!
    expect(withPanelEntry(metrics, ['count'], { metric: 'count' })).toEqual(['count'])
    expect(withPanelEntry(metrics, ['count'], { column: region })).toMatchObject([
      'count',
      { aggregate: 'COUNT_DISTINCT', label: 'COUNT_DISTINCT(region)' },
    ])
    const xAxis = bar.controlPanel.flatMap((s) => s.controls).find((c) => c.name === 'x_axis')!
    expect(withPanelEntry(xAxis, 'country', { column: region })).toBe('region')
  })
})
