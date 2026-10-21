/**
 * Exports the mock backend's sample data and a query corpus with expected results for the Spring
 * Boot backend in `backend/`:
 *
 * - `quasar-dashboard-backend-sample-data/…/sampledata/metadata.json` – databases, datasets, charts,
 *   dashboards (seed state)
 * - `…/sampledata/facts/<table>.csv.gz` – the fact rows of every dataset
 * - `quasar-dashboard-backend/src/test/resources/oracle/cases.json` – queries + results of
 *   `executeQuery()` (the reference engine); the Java tests must produce the same results
 *
 * Run: `pnpm --filter @jentsch/mock-backend export:backend-fixtures`
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { expect, test } from 'vitest'
import type {
  AdhocMetric,
  AggregateFn,
  Dataset,
  Metric,
  QueryObject,
  QueryResult,
  ResultType,
  ResultValue,
} from '../src/contract'
import { SEED_NOW, seedTables } from '../src/db/seed'
import { createDb } from '../src/db/store'
import { executeQuery } from '../src/engine/aggregate'

const here = dirname(fileURLToPath(import.meta.url))
const backend = resolve(here, '../../../backend')
const sampleData = resolve(
  backend,
  'quasar-dashboard-backend-sample-data/src/main/resources/de/jentsch/quasardashboard/sampledata',
)
const oracleFile = resolve(backend, 'quasar-dashboard-backend/src/test/resources/oracle/cases.json')

// ---- sample data ---------------------------------------------------------------------------------

function csvCell(value: ResultValue | undefined, type: string): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number' && /^(TIMESTAMP|DATE)/i.test(type)) {
    const iso = new Date(value).toISOString()
    return /^DATE/i.test(type) ? iso.slice(0, 10) : iso
  }
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function factsCsv(ds: Dataset, rows: ReadonlyArray<Record<string, ResultValue>>): string {
  const header = ds.columns.map((c) => c.column_name).join(',')
  const lines = rows.map((r) => ds.columns.map((c) => csvCell(r[c.column_name], c.type)).join(','))
  return [header, ...lines].join('\n') + '\n'
}

// ---- query corpus ----------------------------------------------------------------------------------

const SALES = 1
const WEB = 2
const EMPLOYEES = 3
const INVENTORY = 4

let optionSeq = 0
function adhoc(aggregate: AggregateFn, column: string | null, label?: string): AdhocMetric {
  optionSeq += 1
  return {
    expressionType: 'SIMPLE',
    aggregate,
    column: column === null ? null : { column_name: column },
    label: label ?? `${aggregate}(${column ?? '*'})`,
    hasCustomLabel: label !== undefined,
    optionName: `metric_${optionSeq}`,
  }
}

interface Case {
  name: string
  dataset: number
  resultType?: ResultType
  query: Partial<QueryObject>
}

const q = (query: Partial<QueryObject>): QueryObject => ({
  columns: [],
  metrics: [],
  filters: [],
  ...query,
})

const cases: Case[] = [
  // ---- aggregation basics
  { name: 'total count', dataset: SALES, query: { metrics: ['count'] } },
  {
    name: 'saved metrics by region',
    dataset: SALES,
    query: { columns: ['region'], metrics: ['total_revenue', 'count', 'avg_order_value'] },
  },
  {
    name: 'two dimensions',
    dataset: SALES,
    query: { columns: ['region', 'country'], metrics: ['count', 'total_revenue'] },
  },
  {
    name: 'every aggregate on numeric columns',
    dataset: SALES,
    query: {
      columns: ['product_line'],
      metrics: [
        adhoc('COUNT', 'quantity'),
        adhoc('COUNT_DISTINCT', 'country'),
        adhoc('SUM', 'quantity'),
        adhoc('AVG', 'unit_price'),
        adhoc('MIN', 'revenue'),
        adhoc('MAX', 'revenue'),
      ],
    },
  },
  { name: 'ad-hoc COUNT(*)', dataset: SALES, query: { metrics: [adhoc('COUNT', null)] } },
  {
    name: 'COUNT and COUNT_DISTINCT ignore NULL',
    dataset: SALES,
    query: {
      columns: ['region'],
      metrics: [adhoc('COUNT', 'channel'), adhoc('COUNT_DISTINCT', 'channel')],
    },
  },
  {
    name: 'custom metric label',
    dataset: SALES,
    query: { columns: ['channel'], metrics: [adhoc('SUM', 'revenue', 'Umsatz "brutto"')] },
  },
  {
    name: 'NULL group sorts last',
    dataset: SALES,
    query: { columns: ['channel'], metrics: ['count'] },
  },
  {
    name: 'boolean dimension',
    dataset: SALES,
    query: { columns: ['is_returned'], metrics: ['count'] },
  },
  {
    name: 'numeric dimension',
    dataset: SALES,
    query: { columns: ['quantity'], metrics: ['count'] },
  },
  {
    name: 'distinct values without metrics',
    dataset: SALES,
    query: { columns: ['product_line'], metrics: [] },
  },
  {
    name: 'pivot cells region x channel',
    dataset: SALES,
    query: { columns: ['region', 'channel'], metrics: ['total_revenue', 'avg_order_value'] },
  },
  // ---- filters
  {
    name: 'filter ==',
    dataset: SALES,
    query: {
      columns: ['country'],
      metrics: ['count'],
      filters: [{ col: 'region', op: '==', val: 'EMEA' }],
    },
  },
  {
    name: 'filter != excludes NULL',
    dataset: SALES,
    query: { metrics: ['count'], filters: [{ col: 'channel', op: '!=', val: 'Online' }] },
  },
  {
    name: 'filter == NULL matches nothing',
    dataset: SALES,
    query: { metrics: ['count'], filters: [{ col: 'region', op: '==', val: null }] },
  },
  {
    name: 'numeric comparisons',
    dataset: SALES,
    query: {
      columns: ['region'],
      metrics: ['count'],
      filters: [
        { col: 'revenue', op: '>', val: 500 },
        { col: 'revenue', op: '<=', val: '1500.5' },
        { col: 'quantity', op: '>=', val: 3 },
        { col: 'quantity', op: '<', val: 18 },
      ],
    },
  },
  {
    name: 'string comparison',
    dataset: SALES,
    query: {
      columns: ['country'],
      metrics: ['count'],
      filters: [{ col: 'country', op: '>', val: 'J' }],
    },
  },
  {
    name: 'IN and NOT IN',
    dataset: SALES,
    query: {
      columns: ['country'],
      metrics: ['count'],
      filters: [
        { col: 'region', op: 'IN', val: ['EMEA', 'AMER'] },
        { col: 'country', op: 'NOT IN', val: ['Germany'] },
      ],
    },
  },
  {
    name: 'NOT IN excludes NULL',
    dataset: SALES,
    query: {
      metrics: ['count'],
      filters: [{ col: 'channel', op: 'NOT IN', val: ['Online', 'Retail'] }],
    },
  },
  {
    name: 'IN with coerced numbers',
    dataset: SALES,
    query: {
      columns: ['quantity'],
      metrics: ['count'],
      filters: [{ col: 'quantity', op: 'IN', val: ['5', 7, 11] }],
    },
  },
  {
    name: 'IN with an empty list',
    dataset: SALES,
    query: { metrics: ['count'], filters: [{ col: 'region', op: 'IN', val: [] }] },
  },
  {
    name: 'LIKE with % and _',
    dataset: SALES,
    query: {
      columns: ['country'],
      metrics: ['count'],
      filters: [{ col: 'country', op: 'LIKE', val: '%a_a%' }],
    },
  },
  {
    name: 'LIKE is case sensitive',
    dataset: SALES,
    query: {
      columns: ['country'],
      metrics: ['count'],
      filters: [{ col: 'country', op: 'LIKE', val: 'c%' }],
    },
  },
  {
    name: 'NOT LIKE',
    dataset: SALES,
    query: {
      columns: ['product_line'],
      metrics: ['count'],
      filters: [{ col: 'product_line', op: 'NOT LIKE', val: '%s' }],
    },
  },
  {
    name: 'ILIKE',
    dataset: SALES,
    query: {
      columns: ['country'],
      metrics: ['count'],
      filters: [{ col: 'country', op: 'ILIKE', val: '%AN%' }],
    },
  },
  {
    name: 'NOT ILIKE',
    dataset: SALES,
    query: {
      columns: ['country'],
      metrics: ['count'],
      filters: [{ col: 'country', op: 'NOT ILIKE', val: 'u%' }],
    },
  },
  {
    name: 'IS NULL and IS NOT NULL',
    dataset: SALES,
    query: {
      columns: ['region'],
      metrics: ['count'],
      filters: [
        { col: 'channel', op: 'IS NULL' },
        { col: 'country', op: 'IS NOT NULL' },
      ],
    },
  },
  {
    name: 'IS TRUE',
    dataset: SALES,
    query: {
      columns: ['region'],
      metrics: ['count', 'total_revenue'],
      filters: [{ col: 'is_returned', op: 'IS TRUE' }],
    },
  },
  {
    name: 'IS FALSE',
    dataset: SALES,
    query: { metrics: ['count'], filters: [{ col: 'is_returned', op: 'IS FALSE' }] },
  },
  {
    name: 'TEMPORAL_RANGE filter',
    dataset: SALES,
    query: {
      columns: ['region'],
      metrics: ['count'],
      filters: [{ col: 'order_date', op: 'TEMPORAL_RANGE', val: '2025-01-01 : 2025-04-01' }],
    },
  },
  {
    name: 'temporal comparison with a date string',
    dataset: SALES,
    query: { metrics: ['count'], filters: [{ col: 'order_date', op: '>=', val: '2026-06-01' }] },
  },
  {
    name: 'extra filters: unknown column rejected, known applied',
    dataset: SALES,
    query: {
      columns: ['region'],
      metrics: ['count'],
      filters: [
        { col: 'warehouse', op: 'IN', val: ['Berlin'], isExtra: true },
        { col: 'channel', op: '==', val: 'Online', isExtra: true },
      ],
    },
  },
  {
    name: 'no rows match (grouped)',
    dataset: SALES,
    query: {
      columns: ['region'],
      metrics: ['count'],
      filters: [{ col: 'region', op: '==', val: 'Nowhere' }],
    },
  },
  {
    name: 'no rows match (totals)',
    dataset: SALES,
    query: {
      metrics: ['count', 'total_revenue', adhoc('MAX', 'quantity')],
      filters: [{ col: 'region', op: '==', val: 'Nowhere' }],
    },
  },
  // ---- time ranges
  ...[
    'Last day',
    'Last week',
    'Last month',
    'Last quarter',
    'Last year',
    'Last 3 days',
    'Last 2 weeks',
  ].map((range): Case => ({
    name: `time range ${range}`,
    dataset: SALES,
    query: { metrics: ['count', 'total_revenue'], granularity: 'order_date', time_range: range },
  })),
  {
    name: 'time range explicit',
    dataset: SALES,
    query: { columns: ['region'], metrics: ['count'], time_range: '2025-01-01 : 2025-07-01' },
  },
  {
    name: 'time range open start',
    dataset: SALES,
    query: { metrics: ['count'], time_range: ' : 2024-12-31' },
  },
  {
    name: 'time range open end with relative start',
    dataset: SALES,
    query: { metrics: ['count'], time_range: '45 days ago : ' },
  },
  {
    name: 'time range and TEMPORAL_RANGE intersect',
    dataset: SALES,
    query: {
      metrics: ['count'],
      time_range: 'Last year',
      filters: [{ col: 'order_date', op: 'TEMPORAL_RANGE', val: '2026-01-01 : 2026-03-01' }],
    },
  },
  // ---- time grains
  ...(['P1D', 'P1W', 'P1M', 'P3M', 'P1Y'] as const).map((grain): Case => ({
    name: `time grain ${grain}`,
    dataset: SALES,
    query: {
      columns: ['order_date'],
      metrics: ['count', adhoc('SUM', 'revenue')],
      time_grain: grain,
      time_range: '2025-12-01 : 2026-06-30',
      orderby: [['order_date', true]],
      is_timeseries: true,
    },
  })),
  ...(['PT1S', 'PT1M', 'PT5M', 'PT15M', 'PT30M', 'PT1H'] as const).map((grain): Case => ({
    name: `time grain ${grain}`,
    dataset: WEB,
    query: {
      columns: ['ts'],
      metrics: ['total_visits'],
      time_grain: grain,
      time_range: '2026-06-29 : 2026-06-30',
      orderby: [['ts', true]],
    },
  })),
  {
    name: 'time grain with series',
    dataset: SALES,
    query: {
      columns: ['order_date', 'region'],
      metrics: [adhoc('SUM', 'revenue')],
      time_grain: 'P1M',
      time_range: '2026-01-01 : 2026-06-30',
      orderby: [['order_date', true]],
    },
  },
  {
    name: 'time grain on a DATE column',
    dataset: EMPLOYEES,
    query: { columns: ['hire_date'], metrics: ['headcount'], time_grain: 'P1Y' },
  },
  {
    name: 'time grain on minutes of the hour data',
    dataset: WEB,
    query: {
      columns: ['ts', 'device'],
      metrics: ['total_visits'],
      time_grain: 'P1D',
      time_range: 'Last week',
    },
  },
  // ---- series limit
  {
    name: 'series limit by first metric',
    dataset: SALES,
    query: {
      columns: ['order_date', 'country'],
      metrics: ['total_revenue'],
      time_grain: 'P3M',
      series_limit: 3,
    },
  },
  {
    name: 'series limit by another metric',
    dataset: SALES,
    query: {
      columns: ['order_date', 'country'],
      metrics: ['total_revenue'],
      time_grain: 'P1Y',
      series_limit: 2,
      series_limit_metric: adhoc('SUM', 'quantity'),
    },
  },
  {
    name: 'series limit keeps the NULL series',
    dataset: SALES,
    query: {
      columns: ['region', 'channel'],
      metrics: ['count'],
      series_limit: 4,
      series_limit_metric: adhoc('COUNT_DISTINCT', 'country'),
      filters: [{ col: 'region', op: '==', val: 'EMEA' }],
    },
  },
  {
    name: 'series limit ignored for one column',
    dataset: SALES,
    query: { columns: ['region'], metrics: ['count'], series_limit: 1 },
  },
  {
    // quantities 2 and 14 share the second rank: the smaller value wins (not "[14]" < "[2]")
    name: 'series limit breaks rank ties by the series value',
    dataset: SALES,
    query: { columns: ['region', 'quantity'], metrics: ['count'], series_limit: 2 },
  },
  {
    name: 'series limit on visits per device',
    dataset: WEB,
    query: {
      columns: ['ts', 'page'],
      metrics: ['total_visits'],
      time_grain: 'P1D',
      time_range: 'Last week',
      series_limit: 2,
      orderby: [
        ['ts', true],
        ['total_visits', false],
      ],
    },
  },
  // ---- order by and paging
  {
    name: 'order by metric descending with limit',
    dataset: SALES,
    query: {
      columns: ['country'],
      metrics: ['total_revenue'],
      orderby: [['total_revenue', false]],
      row_limit: 5,
    },
  },
  {
    name: 'order by a hidden saved metric',
    dataset: SALES,
    query: { columns: ['region'], metrics: ['total_revenue'], orderby: [['count', true]] },
  },
  {
    name: 'order by a hidden ad-hoc metric',
    dataset: SALES,
    query: {
      columns: ['product_line'],
      metrics: ['count'],
      orderby: [[adhoc('SUM', 'quantity'), false]],
    },
  },
  {
    name: 'order by a selected ad-hoc metric object',
    dataset: SALES,
    query: {
      columns: ['product_line'],
      metrics: [adhoc('AVG', 'unit_price')],
      orderby: [[adhoc('AVG', 'unit_price'), true]],
    },
  },
  {
    name: 'order by column descending',
    dataset: SALES,
    query: { columns: ['region'], metrics: ['count'], orderby: [['region', false]] },
  },
  {
    name: 'order by several keys',
    dataset: SALES,
    query: {
      columns: ['region', 'channel'],
      metrics: ['total_revenue'],
      orderby: [
        ['region', true],
        ['total_revenue', false],
      ],
    },
  },
  {
    name: 'offset and limit on aggregated rows',
    dataset: SALES,
    query: {
      columns: ['country'],
      metrics: ['total_revenue'],
      orderby: [['total_revenue', false]],
      row_offset: 3,
      row_limit: 4,
    },
  },
  {
    name: 'row limit 0',
    dataset: SALES,
    query: { columns: ['region'], metrics: ['count'], row_limit: 0 },
  },
  // ---- raw rows
  {
    name: 'raw rows with filter, order and paging',
    dataset: SALES,
    query: {
      columns: ['order_id', 'order_date', 'country', 'revenue', 'is_returned'],
      metrics: null,
      filters: [{ col: 'region', op: '==', val: 'LATAM' }],
      orderby: [['order_id', true]],
      row_offset: 10,
      row_limit: 20,
    },
  },
  {
    name: 'raw rows ordered by two keys',
    dataset: SALES,
    query: {
      columns: ['order_id', 'revenue', 'channel'],
      metrics: null,
      orderby: [
        ['revenue', false],
        ['order_id', true],
      ],
      row_limit: 15,
    },
  },
  {
    name: 'raw rows of all columns',
    dataset: INVENTORY,
    query: {
      columns: [],
      metrics: null,
      filters: [
        { col: 'warehouse', op: '==', val: 'Berlin' },
        { col: 'stock', op: '<', val: 60 },
      ],
      orderby: [['sku', true]],
    },
  },
  {
    name: 'samples report the total row count',
    dataset: SALES,
    resultType: 'samples',
    query: {
      columns: ['region'],
      metrics: ['count'],
      filters: [{ col: 'region', op: '==', val: 'AMER' }],
      orderby: [['order_id', true]],
      row_limit: 5,
    },
  },
  {
    name: 'query result type',
    dataset: SALES,
    resultType: 'query',
    query: { columns: ['region'], metrics: ['count'], time_range: 'Last week' },
  },
  // ---- other datasets
  {
    name: 'average of doubles',
    dataset: WEB,
    query: { columns: ['page'], metrics: ['avg_bounce_rate', 'total_visits'] },
  },
  {
    name: 'heatmap department x level',
    dataset: EMPLOYEES,
    query: { columns: ['department', 'level'], metrics: ['avg_salary', 'headcount'] },
  },
  {
    name: 'boolean filter on employees',
    dataset: EMPLOYEES,
    query: {
      columns: ['department'],
      metrics: ['headcount'],
      filters: [{ col: 'remote', op: 'IS TRUE' }],
    },
  },
  {
    name: 'time range on a DATE column',
    dataset: EMPLOYEES,
    query: { columns: ['level'], metrics: ['headcount'], time_range: 'Last year' },
  },
  {
    name: 'DATE comparison',
    dataset: EMPLOYEES,
    query: {
      metrics: ['headcount', adhoc('MIN', 'salary')],
      filters: [{ col: 'hire_date', op: '<', val: '2016-01-01' }],
    },
  },
  {
    name: 'inventory by warehouse and product line',
    dataset: INVENTORY,
    query: { columns: ['warehouse', 'product_line'], metrics: ['total_stock'] },
  },
  {
    name: 'inventory min max avg',
    dataset: INVENTORY,
    query: {
      columns: ['product_line'],
      metrics: [adhoc('MIN', 'unit_cost'), adhoc('MAX', 'unit_cost'), adhoc('AVG', 'unit_cost')],
    },
  },
  {
    name: 'inventory restocks per week',
    dataset: INVENTORY,
    query: { columns: ['last_restock'], metrics: [adhoc('COUNT', null)], time_grain: 'P1W' },
  },
]

// ---- ordering analysis ---------------------------------------------------------------------------

const keyOf = (m: Metric | string) => (typeof m === 'string' ? m : m.label)

/**
 * The Java backend breaks ties of `orderby` with the group keys, the reference engine keeps the
 * order of first appearance. Results are compared in order only where this cannot differ.
 */
function ordering(c: Case, full: QueryResult): 'exact' | 'unordered' {
  const query = q(c.query)
  const raw = query.metrics === null || c.resultType === 'samples'
  const keys = (query.orderby ?? []).map(([k]) => keyOf(k))
  if (raw && keys.length === 0) {
    if (query.row_limit != null && query.row_limit < full.data.length) {
      throw new Error(`${c.name}: raw rows without orderby must not be limited`)
    }
    return 'unordered'
  }
  if (keys.length === 0) return 'exact'
  const same = (a: Record<string, ResultValue>, b: Record<string, ResultValue>) =>
    keys.every((k) => (a[k] ?? null) === (b[k] ?? null))
  const tieStarts = new Set<number>()
  for (let i = 1; i < full.data.length; i += 1) {
    if (same(full.data[i - 1]!, full.data[i]!)) tieStarts.add(i)
  }
  if (tieStarts.size === 0) return 'exact'
  const offset = query.row_offset ?? 0
  const end = query.row_limit == null ? full.data.length : offset + query.row_limit
  for (const cut of [offset, end]) {
    if (tieStarts.has(cut)) throw new Error(`${c.name}: row_offset/row_limit split a tie group`)
  }
  return 'unordered'
}

test('export sample data and oracle cases for the Spring Boot backend', () => {
  const tables = seedTables()
  const db = createDb()

  mkdirSync(resolve(sampleData, 'facts'), { recursive: true })
  writeFileSync(
    resolve(sampleData, 'metadata.json'),
    JSON.stringify({ now: SEED_NOW.toISOString(), ...tables }, null, 2) + '\n',
  )
  for (const ds of tables.datasets) {
    const csv = factsCsv(ds, db.rows(ds.id) as Array<Record<string, ResultValue>>)
    writeFileSync(
      resolve(sampleData, 'facts', `${ds.table_name}.csv.gz`),
      gzipSync(csv, { level: 9 }),
    )
  }

  const now = db.now()
  const out = cases.map((c) => {
    const ds = db.datasets.get(c.dataset)!
    const query = q(c.query)
    const options = c.resultType ? { resultType: c.resultType } : {}
    const expected = executeQuery(ds, db.rows(ds.id), query, now, options)
    const full = executeQuery(
      ds,
      db.rows(ds.id),
      { ...query, row_limit: null, row_offset: 0 },
      now,
      options,
    )
    const { query: _sql, is_cached: _c, queried_dttm: _t, ...result } = expected
    return {
      name: c.name,
      dataset: c.dataset,
      resultType: c.resultType ?? 'full',
      ordering: c.resultType === 'query' ? 'exact' : ordering(c, full),
      query,
      expected: result,
    }
  })
  const names = new Set(out.map((c) => c.name))
  expect(names.size).toBe(out.length)
  mkdirSync(dirname(oracleFile), { recursive: true })
  writeFileSync(oracleFile, JSON.stringify({ now: now.toISOString(), cases: out }, null, 1) + '\n')
  expect(out.length).toBeGreaterThan(60)
})
