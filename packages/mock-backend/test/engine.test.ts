import { describe, expect, it } from 'vitest'
import type { AdhocMetric, Dataset, DatasetColumn, QueryFilter, QueryObject } from '../src/contract'
import { computeAggregate, executeQuery, MAX_ROW_LIMIT } from '../src/engine/aggregate'
import { toCsv } from '../src/engine/csv'
import { QueryValidationError } from '../src/engine/errors'
import { likeToRegExp } from '../src/engine/filters'
import { truncateToGrain } from '../src/engine/time'
import type { Row } from '../src/db/schema'
import { createDb } from '../src/db/store'

const NOW = new Date('2026-06-30T00:00:00Z')
const T = (s: string) => Date.parse(s)

let colId = 0
const col = (column_name: string, type_generic: 0 | 1 | 2 | 3): DatasetColumn => ({
  id: ++colId,
  column_name,
  verbose_name: null,
  type: ['INT', 'VARCHAR', 'TIMESTAMP', 'BOOLEAN'][type_generic]!,
  type_generic,
  is_dttm: type_generic === 2,
  groupby: true,
  filterable: true,
  description: null,
})

const ds: Dataset = {
  id: 1,
  table_name: 'orders',
  schema: 'public',
  database: { id: 1, database_name: 'db' },
  description: null,
  main_dttm_col: 'ts',
  columns: [
    col('ts', 2),
    col('region', 1),
    col('product', 1),
    col('amount', 0),
    col('qty', 0),
    col('returned', 3),
  ],
  metrics: [
    {
      id: 1,
      metric_name: 'count',
      verbose_name: null,
      expression: 'COUNT(*)',
      d3format: null,
      description: null,
    },
    {
      id: 2,
      metric_name: 'revenue',
      verbose_name: null,
      expression: 'SUM(amount)',
      d3format: null,
      description: null,
    },
    {
      id: 3,
      metric_name: 'products',
      verbose_name: null,
      expression: 'COUNT(DISTINCT product)',
      d3format: null,
      description: null,
    },
  ],
  changed_on: '2026-01-01T00:00:00Z',
}

const rows: Row[] = [
  {
    ts: T('2026-06-01T10:00:00Z'),
    region: 'EMEA',
    product: 'Car',
    amount: 100,
    qty: 1,
    returned: false,
  },
  {
    ts: T('2026-06-02T11:00:00Z'),
    region: 'EMEA',
    product: 'Bike',
    amount: 50,
    qty: 2,
    returned: true,
  },
  {
    ts: T('2026-06-08T12:00:00Z'),
    region: 'APAC',
    product: 'Car',
    amount: 200,
    qty: 3,
    returned: false,
  },
  {
    ts: T('2026-06-15T13:00:00Z'),
    region: 'AMER',
    product: 'Plane',
    amount: 300,
    qty: 1,
    returned: false,
  },
  {
    ts: T('2026-05-20T09:00:00Z'),
    region: 'APAC',
    product: 'Bike',
    amount: null,
    qty: 5,
    returned: null,
  },
  {
    ts: T('2026-04-03T08:00:00Z'),
    region: null,
    product: 'car',
    amount: 10,
    qty: 1,
    returned: false,
  },
]

const q = (over: Partial<QueryObject>): QueryObject => ({
  columns: [],
  metrics: [],
  filters: [],
  ...over,
})
const sum = (column: string): AdhocMetric => ({
  expressionType: 'SIMPLE',
  aggregate: 'SUM',
  column: { column_name: column },
  label: `SUM(${column})`,
  hasCustomLabel: false,
  optionName: `m_${column}`,
})
const run = (query: Partial<QueryObject>, resultType?: 'full' | 'samples' | 'query') =>
  executeQuery(ds, rows, q(query), NOW, resultType ? { resultType } : {})
const count = (query: Partial<QueryObject>) => run({ metrics: ['count'], ...query }).data[0]?.count

describe('executeQuery – filters (U-06)', () => {
  it.each<[QueryFilter, number]>([
    [{ col: 'region', op: '==', val: 'EMEA' }, 2],
    [{ col: 'region', op: '!=', val: 'EMEA' }, 3], // NULL is excluded (SQL semantics)
    [{ col: 'amount', op: '>', val: 100 }, 2],
    [{ col: 'amount', op: '<', val: 100 }, 2],
    [{ col: 'amount', op: '>=', val: 100 }, 3],
    [{ col: 'amount', op: '<=', val: '50' }, 2],
    [{ col: 'product', op: 'LIKE', val: 'C%' }, 2],
    [{ col: 'product', op: 'NOT LIKE', val: 'C%' }, 4],
    [{ col: 'product', op: 'ILIKE', val: 'c_r' }, 3],
    [{ col: 'product', op: 'NOT ILIKE', val: 'c%' }, 3],
    [{ col: 'region', op: 'IS NULL' }, 1],
    [{ col: 'region', op: 'IS NOT NULL' }, 5],
    [{ col: 'region', op: 'IN', val: ['EMEA', 'AMER'] }, 3],
    [{ col: 'region', op: 'NOT IN', val: ['EMEA'] }, 3],
    [{ col: 'returned', op: 'IS TRUE' }, 1],
    [{ col: 'returned', op: 'IS FALSE' }, 4],
    [{ col: 'ts', op: 'TEMPORAL_RANGE', val: '2026-06-01 : 2026-06-08' }, 2],
    [{ col: 'ts', op: '>=', val: '2026-06-08' }, 2],
  ])('%o → %i rows', (filter, expected) => {
    expect(count({ filters: [filter] })).toBe(expected)
  })

  it('combines filters with AND and applies time_range on the granularity column', () => {
    expect(
      count({
        filters: [
          { col: 'region', op: '==', val: 'EMEA' },
          { col: 'amount', op: '>', val: 60 },
        ],
      }),
    ).toBe(1)
    const res = run({ metrics: ['count'], granularity: 'ts', time_range: 'Last month' })
    expect(res.data[0]?.count).toBe(4)
    expect(res.from_dttm).toBe(T('2026-05-30T00:00:00Z'))
    expect(res.to_dttm).toBe(T('2026-06-30T00:00:00Z'))
    expect(res.applied_filters).toEqual([{ column: 'ts' }])
    // main_dttm_col is the default granularity
    expect(run({ metrics: ['count'], time_range: '2026-06-01 : 2026-06-02' }).data[0]?.count).toBe(
      1,
    )
  })

  it('rejects unknown extra filters instead of failing', () => {
    const res = run({
      metrics: ['count'],
      filters: [{ col: 'nope', op: '==', val: 1, isExtra: true }],
    })
    expect(res.rejected_filters).toEqual([{ column: 'nope', reason: 'not_in_datasource' }])
    expect(res.data[0]?.count).toBe(6)
  })

  it('translates LIKE patterns', () => {
    expect(likeToRegExp('a%b_c.', false).test('aXXbYc.')).toBe(true)
    expect(likeToRegExp('a%', false).test('A1')).toBe(false)
    expect(likeToRegExp('a%', true).test('A1')).toBe(true)
  })
})

describe('executeQuery – aggregates (U-07)', () => {
  it('computes every aggregate, ignoring NULLs', () => {
    expect(computeAggregate('COUNT', null, rows)).toBe(6)
    expect(computeAggregate('COUNT', 'amount', rows)).toBe(5)
    expect(computeAggregate('COUNT_DISTINCT', 'product', rows)).toBe(4)
    expect(computeAggregate('SUM', 'amount', rows)).toBe(660)
    expect(computeAggregate('AVG', 'amount', rows)).toBe(132)
    expect(computeAggregate('MIN', 'amount', rows)).toBe(10)
    expect(computeAggregate('MAX', 'amount', rows)).toBe(300)
    expect(computeAggregate('SUM', 'amount', [])).toBeNull()
  })

  it('groups by dimensions with saved and ad-hoc metrics', () => {
    const res = run({ columns: ['region'], metrics: ['count', sum('qty'), 'products'] })
    expect(res.colnames).toEqual(['region', 'count', 'SUM(qty)', 'products'])
    expect(res.coltypes).toEqual([1, 0, 0, 0])
    expect(res.data).toEqual([
      { region: 'AMER', count: 1, 'SUM(qty)': 1, products: 1 },
      { region: 'APAC', count: 2, 'SUM(qty)': 8, products: 2 },
      { region: 'EMEA', count: 2, 'SUM(qty)': 3, products: 2 },
      { region: null, count: 1, 'SUM(qty)': 1, products: 1 },
    ])
    expect(res.rowcount).toBe(4)
  })

  it('returns one row for metrics without dimensions, also when nothing matches', () => {
    expect(run({ metrics: ['revenue'] }).data).toEqual([{ revenue: 660 }])
    expect(
      run({ metrics: ['count', 'revenue'], filters: [{ col: 'region', op: '==', val: 'X' }] }).data,
    ).toEqual([{ count: 0, revenue: null }])
  })

  it('returns distinct values for dimensions without metrics', () => {
    expect(run({ columns: ['product'], metrics: [] }).data.map((r) => r.product)).toEqual([
      'Bike',
      'Car',
      'Plane',
      'car',
    ])
  })
})

describe('executeQuery – time grain (U-08)', () => {
  it('truncates timestamps (UTC, weeks start Monday, quarters)', () => {
    const t = T('2026-06-17T13:47:31.500Z') // Wednesday
    expect(truncateToGrain(t, 'PT1S')).toBe(T('2026-06-17T13:47:31Z'))
    expect(truncateToGrain(t, 'PT1M')).toBe(T('2026-06-17T13:47:00Z'))
    expect(truncateToGrain(t, 'PT5M')).toBe(T('2026-06-17T13:45:00Z'))
    expect(truncateToGrain(t, 'PT15M')).toBe(T('2026-06-17T13:45:00Z'))
    expect(truncateToGrain(t, 'PT30M')).toBe(T('2026-06-17T13:30:00Z'))
    expect(truncateToGrain(t, 'PT1H')).toBe(T('2026-06-17T13:00:00Z'))
    expect(truncateToGrain(t, 'P1D')).toBe(T('2026-06-17T00:00:00Z'))
    expect(truncateToGrain(t, 'P1W')).toBe(T('2026-06-15T00:00:00Z'))
    expect(truncateToGrain(T('2026-06-21T23:00:00Z'), 'P1W')).toBe(T('2026-06-15T00:00:00Z')) // Sunday
    expect(truncateToGrain(t, 'P1M')).toBe(T('2026-06-01T00:00:00Z'))
    expect(truncateToGrain(t, 'P3M')).toBe(T('2026-04-01T00:00:00Z'))
    expect(truncateToGrain(t, 'P1Y')).toBe(T('2026-01-01T00:00:00Z'))
  })

  it('buckets the first temporal column', () => {
    const res = run({
      columns: ['ts'],
      metrics: ['count'],
      time_grain: 'P1M',
      orderby: [['ts', true]],
    })
    expect(res.data).toEqual([
      { ts: T('2026-04-01T00:00:00Z'), count: 1 },
      { ts: T('2026-05-01T00:00:00Z'), count: 1 },
      { ts: T('2026-06-01T00:00:00Z'), count: 4 },
    ])
    expect(res.coltypes).toEqual([2, 0])
    expect(res.query).toContain("date_trunc('month', ts)")
  })
})

describe('executeQuery – series limit, order by, paging (U-09…U-11)', () => {
  it('keeps the top N series by metric (U-09)', () => {
    const res = run({
      columns: ['ts', 'region'],
      metrics: [sum('amount')],
      time_grain: 'P1Y',
      series_limit: 2,
      series_limit_metric: 'count',
    })
    // count per region: APAC 2, EMEA 2, AMER 1, null 1 → APAC, EMEA
    expect(new Set(res.data.map((r) => r.region))).toEqual(new Set(['APAC', 'EMEA']))
  })

  it('breaks rank ties by the series values ascending, NULL last (U-09)', () => {
    const ts = T('2026-06-01T00:00:00Z')
    const series = (column: string, values: Array<string | number | null>) =>
      executeQuery(
        ds,
        values.map((v) => ({ ts, region: 'EMEA', product: 'Car', amount: 1, qty: 1, [column]: v })),
        q({ columns: ['region', column], metrics: ['count'], series_limit: 1 }),
        NOW,
      ).data.map((r) => r[column])
    // compared as values, not as JSON text: "[10]" < "[9]" and "A B" < "A" as text
    expect(series('qty', [10, 9])).toEqual([9])
    expect(series('product', ['A B', 'A'])).toEqual(['A'])
    expect(series('product', [null, 'Z'])).toEqual(['Z'])
  })

  it('orders by metrics (also hidden ones) and columns (U-10)', () => {
    const byRevenue = run({
      columns: ['region'],
      metrics: ['revenue'],
      orderby: [['revenue', false]],
    })
    expect(byRevenue.data.map((r) => r.region)).toEqual(['AMER', 'APAC', 'EMEA', null])
    const hidden = run({ columns: ['region'], metrics: ['count'], orderby: [[sum('qty'), true]] })
    expect(hidden.colnames).toEqual(['region', 'count'])
    expect(hidden.data.map((r) => r.region)).toEqual(['AMER', null, 'EMEA', 'APAC'])
    expect(Object.keys(hidden.data[0]!)).toEqual(['region', 'count'])
    const byColumn = run({ columns: ['region'], metrics: ['count'], orderby: [['region', false]] })
    expect(byColumn.data.map((r) => r.region)).toEqual(['EMEA', 'APAC', 'AMER', null])
  })

  it('applies row_offset/row_limit; samples report the total rowcount (U-11)', () => {
    const page = run({ columns: ['product', 'amount'], metrics: null, row_limit: 2, row_offset: 2 })
    expect(page.data).toEqual([
      { product: 'Car', amount: 200 },
      { product: 'Plane', amount: 300 },
    ])
    expect(page.rowcount).toBe(2)
    const samples = run({ columns: [], metrics: null, row_limit: 2, row_offset: 0 }, 'samples')
    expect(samples.rowcount).toBe(6)
    expect(samples.colnames).toEqual(ds.columns.map((c) => c.column_name))
    expect(samples.data).toHaveLength(2)
    const queryOnly = run({ columns: ['region'], metrics: ['count'] }, 'query')
    expect(queryOnly.data).toEqual([])
    expect(queryOnly.query).toMatch(
      /^SELECT region,\s+COUNT\(\*\) AS "count"\nFROM public.orders\nGROUP BY 1/,
    )
  })
})

describe('executeQuery – validation errors → 422 (U-12)', () => {
  it.each<[string, Partial<QueryObject>]>([
    ['unknown column', { columns: ['nope'], metrics: ['count'] }],
    ['unknown metric', { metrics: ['nope'] }],
    ['unknown filter column', { metrics: ['count'], filters: [{ col: 'nope', op: '==', val: 1 }] }],
    [
      'unknown operator',
      { metrics: ['count'], filters: [{ col: 'region', op: 'XX' as '==', val: 1 }] },
    ],
    ['SUM on string', { metrics: [{ ...sum('region') }] }],
    ['duplicate labels', { metrics: ['count', { ...sum('qty'), label: 'count' }] }],
    ['row limit too high', { metrics: ['count'], row_limit: 50001 }],
    ['invalid time range', { metrics: ['count'], time_range: 'Yesterday-ish' }],
    [
      'non temporal granularity',
      { metrics: ['count'], granularity: 'region', time_range: 'Last week' },
    ],
    ['invalid time grain', { columns: ['ts'], metrics: ['count'], time_grain: 'P2D' as 'P1D' }],
    ['IN without values', { metrics: ['count'], filters: [{ col: 'region', op: 'IN' }] }],
    [
      'not numeric value',
      { metrics: ['count'], filters: [{ col: 'amount', op: '>', val: 'abc' }] },
    ],
  ])('%s', (_name, query) => {
    expect(() => run(query)).toThrow(QueryValidationError)
  })
})

describe('row limit', () => {
  it('caps a missing row_limit at MAX_ROW_LIMIT unless the caller asks for all rows', () => {
    const many: Row[] = Array.from({ length: MAX_ROW_LIMIT + 1 }, (_, i) => ({
      ...rows[0]!,
      qty: i,
    }))
    const capped = executeQuery(ds, many, q({ columns: ['qty'], metrics: null }), NOW)
    expect(capped.data).toHaveLength(MAX_ROW_LIMIT)
    expect(capped.query).toContain(`LIMIT ${MAX_ROW_LIMIT}`)
    const nullLimit = executeQuery(
      ds,
      many,
      q({ columns: ['qty'], metrics: null, row_limit: null }),
      NOW,
    )
    expect(nullLimit.data).toHaveLength(MAX_ROW_LIMIT)
    const all = executeQuery(ds, many, q({ columns: ['qty'], metrics: null }), NOW, {
      unlimited: true,
    })
    expect(all.data).toHaveLength(MAX_ROW_LIMIT + 1)
  })
})

describe('toCsv', () => {
  it('writes RFC-4180 CSV with header, quoting and ISO dates', () => {
    const res = run({ columns: ['ts', 'product'], metrics: null, row_limit: 1 })
    expect(toCsv(res)).toBe('ts,product\r\n2026-06-01T10:00:00.000Z,Car\r\n')
    const tricky = toCsv({
      ...res,
      colnames: ['a', 'b'],
      coltypes: [1, 1],
      data: [
        { a: 'x,y', b: 'say "hi"' },
        { a: null, b: 'line\nbreak' },
      ],
    })
    expect(tricky).toBe('a,b\r\n"x,y","say ""hi"""\r\n,"line\nbreak"\r\n')
  })

  it('neutralizes text that spreadsheets would run as a formula', () => {
    const res = run({ columns: ['product'], metrics: null, row_limit: 1 })
    const csv = toCsv({
      ...res,
      colnames: ['=label', 'n'],
      coltypes: [1, 0],
      data: [
        { '=label': '=HYPERLINK("http://x")', n: -5 },
        { '=label': '+1', n: 3 },
        { '=label': '-2', n: 0 },
        { '=label': '@SUM(A1)', n: 1 },
        { '=label': 'ok-text', n: 2 },
      ],
    })
    expect(csv.split('\r\n')).toEqual([
      "'=label,n",
      `"'=HYPERLINK(""http://x"")",-5`,
      "'+1,3",
      "'-2,0",
      "'@SUM(A1),1",
      'ok-text,2',
      '',
    ])
  })
})

describe('numeric precision and pseudo SQL', () => {
  it('sums have no floating point noise, also for large values', () => {
    const rows: Row[] = [0.1, 0.2, 1440209.74].map((amount) => ({ amount }))
    expect(computeAggregate('SUM', 'amount', rows)).toBe(1440210.04)
    expect(computeAggregate('AVG', 'amount', [{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.15)
  })

  it('orders by the expression of a saved metric that is not selected', () => {
    const db = createDb()
    const sales = db.datasets.get(1)!
    const result = executeQuery(
      sales,
      db.rows(1),
      { columns: ['region'], metrics: ['total_revenue'], orderby: [['count', true]], filters: [] },
      db.now(),
    )
    expect(result.query).toContain('ORDER BY COUNT(*) ASC')
    expect(result.data.map((r) => r.region)).toEqual(['LATAM', 'APAC', 'AMER', 'EMEA'])
    expect(result.data.find((r) => r.region === 'AMER')?.total_revenue).toBe(1440210.04)
  })
})
