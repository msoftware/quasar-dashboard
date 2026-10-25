import { beforeAll, describe, expect, it } from 'vitest'
import { createDb, executeQuery, seedTables } from '@jentsch/mock-backend'
import type { ChartParams, Dataset, QueryContext, QueryResult, VizPlugin } from '../../src/types'
import { registerBuiltinVizTypes, BUILTIN_PLUGINS } from '../../src/viz/builtins'
import { getVizPlugin } from '../../src/viz/registry'
import { initialParams, transferParams, adaptParamsToDataset } from '../../src/viz/shared/params'
import { defaultTransformContext } from '../../src/viz/shared/chart-options'
import { usesTimeGrain } from '../../src/viz/shared/query'
import { transformTableProps } from '../../src/viz/table'
import { transformBigNumberProps } from '../../src/viz/big_number'
import type { BigNumberParams, TableParams } from '../../src/types'

const db = createDb()
const tables = seedTables()
const sales = tables.datasets.find((d) => d.table_name === 'sales') as Dataset
const ctx = defaultTransformContext({ locale: 'en' })

beforeAll(registerBuiltinVizTypes)

/** Executes the plugin's queries against the seed data (deterministic fixture). */
function run(plugin: VizPlugin, params: ChartParams): QueryResult[] {
  return plugin
    .buildQuery(params, { filters: [] })
    .map((q) => executeQuery(sales, db.rows(sales.id), q, db.now()))
}

const chartParams = (id: number) => tables.charts.find((c) => c.id === id)!.params

describe('seeded charts are consistent with buildQuery', () => {
  it.each(tables.charts.map((c) => [c.id, c.slice_name, c] as const))(
    'chart %i (%s)',
    (_id, _name, chart) => {
      const plugin = getVizPlugin(chart.viz_type)
      if (!plugin || !BUILTIN_PLUGINS.some((b) => b.type === plugin.type)) return
      const ctxQueries = (chart.query_context as QueryContext).queries
      expect(plugin.buildQuery(chart.params, { filters: [] })).toEqual(ctxQueries)
    },
  )
})

describe('usesTimeGrain', () => {
  it('is true only for charts grouping by a temporal column', () => {
    const uses = (id: number) => {
      const chart = tables.charts.find((c) => c.id === id)!
      return usesTimeGrain(getVizPlugin(chart.viz_type)!, chart.params, sales)
    }
    expect(uses(1)).toBe(false) // bar by region
    expect(uses(2)).toBe(true) // line over order_date
    expect(uses(3)).toBe(false) // pie
    expect(uses(4)).toBe(true) // big number with trend
    const table = getVizPlugin('table')!
    expect(usesTimeGrain(table, { ...chartParams(5), groupby: ['order_date'] }, sales)).toBe(true)
    expect(usesTimeGrain(table, { ...chartParams(5), groupby: ['order_date'] }, null)).toBe(true)
  })
})

describe('table (U-13/14)', () => {
  const plugin = () => getVizPlugin('table')!

  it('buildQuery – default config, raw mode, totals, server pagination, extra filters', () => {
    const p = {
      ...initialParams(plugin(), sales),
      groupby: ['region'],
      metrics: ['count'],
    } as TableParams
    expect(plugin().buildQuery(p, { filters: [] })).toMatchSnapshot()
    expect(
      plugin().buildQuery(
        {
          ...p,
          query_mode: 'raw',
          all_columns: ['order_id', 'region'],
          orderby: [
            ['region', true],
            ['count', false],
          ],
        },
        { filters: [] },
      ),
    ).toMatchSnapshot()
    expect(plugin().buildQuery({ ...p, show_totals: true }, { filters: [] })).toHaveLength(2)
    expect(
      plugin().buildQuery({ ...p, server_pagination: true, page_length: 10 }, { filters: [] })[0],
    ).toMatchObject({ row_limit: 11, row_offset: 0 })
    const withExtra = plugin().buildQuery(p, {
      filters: [{ col: 'region', op: 'IN', val: ['EMEA'] }],
      time_range: 'Last year',
      granularity: 'order_date',
    })
    expect(withExtra[0]).toMatchObject({
      filters: [{ col: 'region', op: 'IN', val: ['EMEA'], isExtra: true }],
      time_range: 'Last year',
      granularity: 'order_date',
    })
  })

  it('validate – metrics required in aggregate mode, columns in raw mode', () => {
    const p = { ...initialParams(plugin(), sales) } as TableParams
    expect(
      plugin()
        .validate(p, sales)
        .map((e) => e.control),
    ).toEqual(['metrics'])
    expect(
      plugin()
        .validate({ ...p, query_mode: 'raw' }, sales)
        .map((e) => e.control),
    ).toEqual(['all_columns'])
    // the message names the metric as the chip shows it (verbose name)
    expect(plugin().validate({ ...p, metrics: ['count', 'count'] }, sales)[0]).toMatchObject({
      messageKey: 'validation.duplicateLabel',
      params: { label: 'Count' },
    })
  })

  it('transformProps – columns, formats, totals, conditional formatting', () => {
    const p = chartParams(5) as TableParams
    const vm = transformTableProps(p, run(plugin(), p), ctx)
    expect(vm.columns).toMatchSnapshot()
    expect(vm.rows).toHaveLength(15)
    expect(vm.totals).toEqual({ count: 5000, total_revenue: expect.any(Number) })
    expect(vm.conditional).toEqual([
      { column: 'total_revenue', operator: '>', value: 400000, color: '#2e7d32' },
    ])
    const paged = transformTableProps(
      { ...p, server_pagination: true, page_length: 10 },
      run(plugin(), { ...p, server_pagination: true, page_length: 10 }),
      ctx,
    )
    expect(paged.rows).toHaveLength(10)
    expect(paged.hasMore).toBe(true)
  })
})

describe('big number (U-15/16)', () => {
  const plugin = () => getVizPlugin('big_number')!

  it('buildQuery – with and without trend', () => {
    const p = { ...initialParams(plugin(), sales), metric: 'total_revenue' } as BigNumberParams
    expect(plugin().buildQuery(p, { filters: [] })).toMatchSnapshot()
    expect(plugin().buildQuery({ ...p, show_trend: false }, { filters: [] })).toEqual([
      {
        columns: [],
        metrics: ['total_revenue'],
        filters: [],
        granularity: 'order_date',
        time_range: 'No filter',
        time_grain: null,
        row_limit: 1,
      },
    ])
    expect(plugin().buildQuery(p, { filters: [], time_grain: 'P1M' })[0]?.time_grain).toBe('P1M')
  })

  it('validate', () => {
    const p = { ...initialParams(plugin(), sales) } as BigNumberParams
    expect(
      plugin()
        .validate(p, sales)
        .map((e) => e.control),
    ).toEqual(['metric'])
    expect(
      plugin()
        .validate({ ...p, metric: 'count', compare_lag: 0 }, sales)
        .map((e) => e.control),
    ).toEqual(['compare_lag'])
  })

  it('transformProps – last value, change vs. lag, sentiment, sparkline', () => {
    const p = chartParams(4) as BigNumberParams
    const vm = transformBigNumberProps(p, run(plugin(), p), ctx)
    expect({ ...vm, sparkline: vm.sparkline ? 'option' : null }).toMatchSnapshot()
    expect(vm.sparkline).toMatchObject({ animation: false, series: [{ type: 'line' }] })
    const bad = transformBigNumberProps({ ...p, increase_is_good: false }, run(plugin(), p), ctx)
    expect(bad.sentiment).not.toBe(vm.sentiment === 'neutral' ? 'x' : vm.sentiment)
    const single = transformBigNumberProps(
      { ...p, show_trend: false },
      run(plugin(), { ...p, show_trend: false }),
      ctx,
    )
    expect(single.change).toBeNull()
    expect(single.value).toBeGreaterThan(0)
  })
})

describe('param handling (FR-EX-1/2)', () => {
  it('transfers metrics, dimensions, filters and time between viz types', () => {
    const table = getVizPlugin('table')!
    const big = getVizPlugin('big_number')!
    const from = {
      ...chartParams(5),
      adhoc_filters: [{ col: 'region', op: '==' as const, val: 'EMEA' }],
    }
    const to = transferParams(from, table, big, sales)
    expect(to).toMatchObject({
      viz_type: 'big_number',
      metric: 'count',
      adhoc_filters: from.adhoc_filters,
      datasource: '1__table',
    })
    const back = transferParams(to, big, table, sales)
    expect(back).toMatchObject({ viz_type: 'table', metrics: ['count'] })
  })

  it('does not override required defaults with empty values (table → big number keeps P1D)', () => {
    const table = getVizPlugin('table')!
    const big = getVizPlugin('big_number')!
    const fresh: ChartParams = { ...initialParams(table, sales), metrics: ['total_revenue'] }
    expect(fresh.time_grain_sqla).toBeNull()
    const to = transferParams(fresh, table, big, sales)
    expect(to.time_grain_sqla).toBe('P1D')
    expect(big.validate(to, sales)).toEqual([])
  })

  it('transfers only controls the source type offers (table → bar keeps the legend)', () => {
    const table = getVizPlugin('table')!
    const bar = getVizPlugin('bar')!
    const line = getVizPlugin('line')!
    const fromTable: TableParams = {
      ...(initialParams(table, sales) as TableParams),
      groupby: ['region'],
      metrics: ['count'],
    }
    expect(fromTable.show_legend).toBe(false)
    const asBar = transferParams(fromTable, table, bar, sales)
    expect(asBar).toMatchObject({ x_axis: 'region', metrics: ['count'], show_legend: true })
    // a legend setting chosen in a type that offers it survives the switch
    const asLine = transferParams(
      { ...asBar, show_legend: false, legend_position: 'bottom' },
      bar,
      line,
      sales,
    )
    expect(asLine).toMatchObject({ show_legend: false, legend_position: 'bottom' })
  })

  it('resets controls that do not fit another dataset', () => {
    const web = tables.datasets.find((d) => d.table_name === 'web_traffic') as Dataset
    const { params, reset } = adaptParamsToDataset(chartParams(5), getVizPlugin('table')!, web)
    expect(reset).toEqual(
      expect.arrayContaining(['groupby', 'metrics', 'orderby', 'granularity_sqla']),
    )
    expect(params).toMatchObject({
      datasource: '2__table',
      granularity_sqla: 'ts',
      groupby: [],
      metrics: [],
    })
  })
})
