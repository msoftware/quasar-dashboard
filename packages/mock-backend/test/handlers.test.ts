import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { Chart, Dashboard, DatasetListItem, ListResponse, QueryContext } from '../src/contract'
import { createMockServer } from '../src/node'
import { serverError, networkError, emptyResult, validationError } from '../src/scenarios'
import { DATASET_IDS, SEED_NOW } from '../src/db/seed'

const { server, db } = createMockServer()
const BASE = 'http://api.test/api/v1'

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  server.resetHandlers()
  db.reset()
})
afterAll(() => server.close())

const q = (obj: unknown) => `?q=${encodeURIComponent(JSON.stringify(obj))}`
async function get<T>(path: string): Promise<{ status: number; body: T }> {
  const res = await fetch(`${BASE}${path}`)
  return { status: res.status, body: (await res.json()) as T }
}
async function send<T>(
  method: string,
  path: string,
  body: unknown,
): Promise<{ status: number; body: T }> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: (await res.json()) as T }
}

describe('seed data', () => {
  it('is deterministic and has the documented shape', () => {
    expect(db.rows(DATASET_IDS.sales)).toHaveLength(5000)
    expect(db.rows(DATASET_IDS.employees)).toHaveLength(300)
    expect(db.rows(DATASET_IDS.web_traffic)).toHaveLength(90 * 24 * 15)
    expect(db.rows(DATASET_IDS.sales)[0]).toMatchInlineSnapshot(`
      {
        "channel": "Online",
        "country": "Spain",
        "is_returned": false,
        "order_date": 1719723180000,
        "order_id": 100001,
        "product_line": "Motorcycles",
        "quantity": 10,
        "region": "EMEA",
        "revenue": 737.5,
        "unit_price": 73.75,
      }
    `)
    const last = db.rows(DATASET_IDS.sales).at(-1)!
    expect(last.order_date as number).toBeLessThan(SEED_NOW.getTime())
    expect(db.charts.size).toBe(10)
    expect(new Set([...db.charts.values()].map((c) => c.viz_type)).size).toBe(8)
    expect([...db.dashboards.values()].map((d) => d.dashboard_title)).toEqual([
      'Sales Overview',
      'Web Traffic',
      'Leeres Dashboard',
    ])
  })
})

describe('list endpoints', () => {
  it('filters datasets with ct on table_name and returns count/ids/result', async () => {
    const { status, body } = await get<ListResponse<DatasetListItem>>(
      `/dataset/${q({ filters: [{ col: 'table_name', opr: 'ct', value: 'SAL' }], page: 0, page_size: 25 })}`,
    )
    expect(status).toBe(200)
    expect(body.count).toBe(1)
    expect(body.ids).toEqual([1])
    expect(body.result[0]).toMatchObject({ table_name: 'sales', column_count: 10 })
    expect(body.result[0]).not.toHaveProperty('columns')
  })

  it('paginates and sorts; count is before pagination', async () => {
    const { body } = await get<ListResponse<DatasetListItem>>(
      `/dataset/${q({ order_column: 'table_name', order_direction: 'desc', page: 1, page_size: 2 })}`,
    )
    expect(body.count).toBe(4)
    expect(body.result.map((d) => d.table_name)).toEqual(['inventory', 'employees'])
  })

  it('supports eq/sw/in/neq and dataset filter by database id', async () => {
    const byDb = await get<ListResponse<DatasetListItem>>(
      `/dataset/${q({ filters: [{ col: 'database', opr: 'eq', value: 2 }] })}`,
    )
    expect(byDb.body.result.map((d) => d.table_name)).toEqual(['inventory'])
    const sw = await get<ListResponse<Chart>>(
      `/chart/${q({ filters: [{ col: 'slice_name', opr: 'sw', value: 'revenue' }] })}`,
    )
    expect(sw.body.count).toBe(5)
    const inViz = await get<ListResponse<Chart>>(
      `/chart/${q({ filters: [{ col: 'viz_type', opr: 'in', value: ['pie', 'line'] }] })}`,
    )
    expect(inViz.body.count).toBe(3)
    const unpublished = await get<ListResponse<Dashboard>>(
      `/dashboard/${q({ filters: [{ col: 'published', opr: 'eq', value: false }] })}`,
    )
    expect(unpublished.body.result.map((d) => d.slug)).toEqual(['empty'])
    expect(unpublished.body.result[0]).not.toHaveProperty('position_json')
  })

  it('rejects invalid q with 400', async () => {
    expect((await fetch(`${BASE}/dataset/?q=%7Bnope`)).status).toBe(400)
    expect((await get(`/dataset/${q({ page_size: 101 })}`)).status).toBe(400)
    expect(
      (await get(`/dataset/${q({ filters: [{ col: 'secret', opr: 'eq', value: 1 }] })}`)).status,
    ).toBe(400)
  })

  it('lists databases and returns details', async () => {
    const list = await get<ListResponse<{ database_name: string }>>('/database/')
    expect(list.body.result.map((d) => d.database_name)).toEqual(['analytics', 'warehouse'])
    expect((await get('/database/2')).body).toEqual({
      id: 2,
      result: { id: 2, database_name: 'warehouse', backend: 'duckdb' },
    })
    expect((await get('/database/99')).status).toBe(404)
  })
})

describe('datasets', () => {
  it('returns details and distinct column values (search, limit, filters)', async () => {
    const ds = await get<{ result: { columns: unknown[]; metrics: unknown[] } }>('/dataset/1')
    expect(ds.body.result.columns).toHaveLength(10)
    expect(ds.body.result.metrics).toHaveLength(3)
    const values = await get<{ result: string[]; count: number }>('/dataset/1/column/region/values')
    expect(values.body).toEqual({ result: ['AMER', 'APAC', 'EMEA', 'LATAM'], count: 4 })
    const search = await get<{ result: string[] }>(
      '/dataset/1/column/country/values?search=an&limit=2',
    )
    expect(search.body.result).toEqual(['Canada', 'France'])
    const filters = encodeURIComponent(JSON.stringify([{ col: 'region', op: 'IN', val: ['AMER'] }]))
    const cascaded = await get<{ result: string[] }>(
      `/dataset/1/column/country/values?filters=${filters}`,
    )
    expect(cascaded.body.result).toEqual(['Canada', 'United States'])
    expect((await get('/dataset/1/column/nope/values')).status).toBe(404)
  })
})

describe('chart data', () => {
  const ctx = (over: Partial<QueryContext> = {}): QueryContext => ({
    datasource: { id: 1, type: 'table' },
    queries: [
      {
        columns: ['region'],
        metrics: ['count'],
        filters: [{ col: 'region', op: 'IN', val: ['EMEA', 'APAC'] }],
        orderby: [['count', false]],
        row_limit: 10,
      },
    ],
    result_format: 'json',
    result_type: 'full',
    ...over,
  })

  it('executes queries and reports cache hits unless forced', async () => {
    const first = await send<{
      result: Array<{ rowcount: number; is_cached: boolean; colnames: string[] }>
    }>('POST', '/chart/data', ctx())
    expect(first.status).toBe(200)
    expect(first.body.result[0]).toMatchObject({
      rowcount: 2,
      is_cached: false,
      colnames: ['region', 'count'],
    })
    const second = await send<{ result: Array<{ is_cached: boolean }> }>(
      'POST',
      '/chart/data',
      ctx(),
    )
    expect(second.body.result[0]?.is_cached).toBe(true)
    const forced = await send<{ result: Array<{ is_cached: boolean }> }>(
      'POST',
      '/chart/data',
      ctx({ force: true }),
    )
    expect(forced.body.result[0]?.is_cached).toBe(false)
  })

  it('returns CSV with Content-Disposition for result_format csv', async () => {
    const res = await fetch(`${BASE}/chart/data`, {
      method: 'POST',
      body: JSON.stringify(ctx({ result_format: 'csv' })),
    })
    expect(res.headers.get('Content-Type')).toBe('text/csv; charset=utf-8')
    expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="sales.csv"')
    const text = await res.text()
    expect(text.split('\r\n')[0]).toBe('region,count')
  })

  it('maps errors: 422 invalid query, 404 dataset, 400 payload', async () => {
    const bad = ctx({ queries: [{ columns: ['nope'], metrics: ['count'], filters: [] }] })
    const r422 = await send<{ message: string; errors: Array<{ error_type: string }> }>(
      'POST',
      '/chart/data',
      bad,
    )
    expect(r422.status).toBe(422)
    expect(r422.body.errors[0]?.error_type).toBe('INVALID_COLUMN_ERROR')
    expect(
      (await send('POST', '/chart/data', ctx({ datasource: { id: 99, type: 'table' } }))).status,
    ).toBe(404)
    expect((await send('POST', '/chart/data', { queries: [] })).status).toBe(400)
  })

  it('limits the queries per request and caches only results up to MAX_CACHED_ROWS rows', async () => {
    const many = ctx({ queries: Array.from({ length: 101 }, () => ctx().queries[0]!) })
    const tooMany = await send<{ message: Record<string, string[]> }>('POST', '/chart/data', many)
    expect(tooMany.status).toBe(400)
    expect(tooMany.body.message.queries).toEqual(['At most 100 queries per request.'])
    const hundred = ctx({ queries: Array.from({ length: 100 }, () => ctx().queries[0]!) })
    expect((await send('POST', '/chart/data', hundred)).status).toBe(200)

    // 32,400 raw rows of web_traffic: answered, but not cached
    const raw = ctx({
      datasource: { id: 2, type: 'table' },
      queries: [{ columns: ['ts', 'page'], metrics: null, filters: [], row_limit: null }],
    })
    const first = await send<{ result: Array<{ rowcount: number; is_cached: boolean }> }>(
      'POST',
      '/chart/data',
      raw,
    )
    expect(first.body.result[0]?.rowcount).toBe(32_400)
    const second = await send<{ result: Array<{ is_cached: boolean }> }>('POST', '/chart/data', raw)
    expect(second.body.result[0]?.is_cached).toBe(false)
  })

  it('removes control characters and quotes from CSV file names', async () => {
    db.charts.get(1)!.slice_name = 'Bad "name"\r\nX-Injected: 1'
    const csv = await fetch(`${BASE}/chart/1/data?format=csv`)
    expect(csv.headers.get('Content-Disposition')).toBe(
      'attachment; filename="Bad nameX-Injected: 1.csv"',
    )
  })

  it('serves saved chart data as JSON and CSV', async () => {
    const json = await get<{ result: Array<{ colnames: string[] }> }>('/chart/1/data')
    expect(json.body.result[0]?.colnames).toEqual(['region', 'total_revenue'])
    const csv = await fetch(`${BASE}/chart/1/data?format=csv`)
    expect(csv.headers.get('Content-Disposition')).toContain('Revenue by Region.csv')
  })

  it('runs saved chart data on the dataset of the chart', async () => {
    // a stored context pointing elsewhere (written before the consistency check existed)
    const chart = db.charts.get(1)!
    chart.query_context = { ...chart.query_context!, datasource: { id: 3, type: 'table' } }
    const res = await get<{ result: Array<{ colnames: string[] }> }>('/chart/1/data')
    expect(res.status).toBe(200)
    expect(res.body.result[0]?.colnames).toEqual(['region', 'total_revenue'])
  })
})

describe('chart CRUD', () => {
  const create = {
    slice_name: 'My chart',
    viz_type: 'bar',
    datasource_id: 1,
    datasource_type: 'table',
    params: { viz_type: 'bar', datasource: '1__table' },
  }

  it('accepts custom viz types of registered plugins, rejects invalid names', async () => {
    const gauge = await send<{ result: Chart }>('POST', '/chart/', {
      ...create,
      viz_type: 'gauge',
      params: { viz_type: 'gauge', datasource: '1__table' },
    })
    expect(gauge.status).toBe(201)
    expect(gauge.body.result.viz_type).toBe('gauge')
    const bad = await send('POST', '/chart/', { ...create, viz_type: 'Not Valid!' })
    expect(bad.status).toBe(400)
  })

  it('creates, updates, links to dashboards and deletes', async () => {
    const created = await send<{ id: number; result: Chart }>('POST', '/chart/', {
      ...create,
      dashboards: [3],
    })
    expect(created.status).toBe(201)
    expect(created.body.result).toMatchObject({
      slice_name: 'My chart',
      dashboards: [3],
      changed_on: SEED_NOW.toISOString(),
    })
    const dash = db.dashboards.get(3)!
    expect(dash.position_json.layout).toEqual([
      { i: `chart-${created.body.id}`, x: 0, y: 0, w: 6, h: 8, minW: 2, minH: 2 },
    ])

    const updated = await send<{ result: Chart }>('PUT', `/chart/${created.body.id}`, {
      slice_name: 'Renamed',
    })
    expect(updated.body.result.slice_name).toBe('Renamed')

    const del = await fetch(`${BASE}/chart/${created.body.id}`, { method: 'DELETE' })
    expect(await del.json()).toEqual({ message: 'OK' })
    expect(db.dashboards.get(3)!.position_json.items).toEqual([])
    expect((await get(`/chart/${created.body.id}`)).status).toBe(404)
  })

  it('rejects a query_context on another dataset than datasource_id', async () => {
    const queryContext = (id: number) => ({
      datasource: { id, type: 'table' },
      queries: [{ columns: [], metrics: ['count'], filters: [] }],
      result_format: 'json',
      result_type: 'full',
    })
    const post = await send<{ message: Record<string, string[]> }>('POST', '/chart/', {
      ...create,
      query_context: queryContext(2),
    })
    expect(post.status).toBe(400)
    expect(post.body.message.query_context).toEqual(['datasource.id must equal datasource_id.'])
    // partial update: compared with the stored datasource_id (chart 1 is on dataset 1)
    expect((await send('PUT', '/chart/1', { query_context: queryContext(2) })).status).toBe(400)
    expect((await send('PUT', '/chart/1', { query_context: queryContext(1) })).status).toBe(200)
    expect(
      (await send('PUT', '/chart/1', { datasource_id: 2, query_context: queryContext(2) })).status,
    ).toBe(200)
    expect((await send('PUT', '/chart/1', { query_context: [] })).status).toBe(400)
  })

  it('rejects writes based on an outdated version (optimistic locking)', async () => {
    const before = await get<{ result: Chart }>('/chart/1')
    expect(before.body.result.version).toBe(1)
    const first = await send<{ result: Chart }>('PUT', '/chart/1', {
      slice_name: 'First',
      version: 1,
    })
    expect(first.status).toBe(200)
    expect(first.body.result.version).toBe(2)
    const stale = await send<{ message: Record<string, string[]> }>('PUT', '/chart/1', {
      slice_name: 'Second',
      version: 1,
    })
    expect(stale.status).toBe(409)
    expect(stale.body.message.version).toEqual([
      'Chart was changed by someone else. Reload and try again.',
    ])
    expect(db.charts.get(1)!.slice_name).toBe('First')
    // without version the write is not checked
    expect((await send('PUT', '/chart/1', { slice_name: 'Third' })).status).toBe(200)
    expect((await send('PUT', '/chart/1', { version: 'x' })).status).toBe(400)
  })

  it('validates payloads with field errors', async () => {
    const res = await send<{ message: Record<string, string[]> }>('POST', '/chart/', {
      ...create,
      slice_name: '',
      datasource_id: 99,
    })
    expect(res.status).toBe(400)
    expect(Object.keys(res.body.message).sort()).toEqual(['datasource_id', 'slice_name'])
  })

  it('removes deleted charts from dashboards and filter scopes', async () => {
    db.dashboards.get(1)!.json_metadata.native_filter_configuration[0]!.scope.excluded = [1, 2]
    await fetch(`${BASE}/chart/1`, { method: 'DELETE' })
    const d = db.dashboards.get(1)!
    expect(d.position_json.items.some((i) => i.type === 'chart' && i.chartId === 1)).toBe(false)
    expect(d.position_json.layout.some((l) => l.i === 'chart-1')).toBe(false)
    expect(d.json_metadata.native_filter_configuration[0]!.scope.excluded).toEqual([2])
  })
})

describe('dashboard CRUD', () => {
  it('reads by id or slug and lists its charts', async () => {
    const bySlug = await get<{ id: number; result: Dashboard }>('/dashboard/sales-overview')
    expect(bySlug.body.id).toBe(1)
    expect(bySlug.body.result.charts).toEqual([4, 1, 2, 3, 6, 7, 8, 5])
    const charts = await get<{ result: Chart[] }>('/dashboard/1/charts')
    expect(charts.body.result).toHaveLength(8)
    expect(charts.body.result[0]?.dashboards).toEqual([1])
    const chartsBySlug = await get<{ result: Chart[] }>('/dashboard/sales-overview/charts')
    expect(chartsBySlug.body.result.map((c) => c.id)).toEqual(charts.body.result.map((c) => c.id))
    expect((await get('/dashboard/nope')).status).toBe(404)
    expect((await get('/dashboard/nope/charts')).status).toBe(404)
  })

  it('creates with defaults, rejects duplicate slugs (409), updates and deletes', async () => {
    const created = await send<{ id: number; result: Dashboard }>('POST', '/dashboard/', {
      dashboard_title: 'New',
      slug: 'new',
    })
    expect(created.status).toBe(201)
    expect(created.body.result.position_json).toEqual({
      version: 1,
      columns: 12,
      rowHeight: 50,
      items: [],
      layout: [],
    })
    expect(created.body.result.json_metadata.refresh_frequency).toBe(0)
    expect(
      (await send('POST', '/dashboard/', { dashboard_title: 'Other', slug: 'new' })).status,
    ).toBe(409)
    expect(
      (await send('POST', '/dashboard/', { dashboard_title: 'x', slug: 'Bad Slug' })).status,
    ).toBe(400)
    expect((await send('POST', '/dashboard/', { dashboard_title: '' })).status).toBe(400)

    const position = {
      version: 1,
      columns: 12,
      rowHeight: 50,
      items: [{ id: 'chart-1', type: 'chart', chartId: 1 }],
      layout: [{ i: 'chart-1', x: 6, y: 0, w: 6, h: 8 }],
    }
    const put = await send<{ result: Dashboard }>('PUT', `/dashboard/${created.body.id}`, {
      position_json: position,
      json_metadata: { refresh_frequency: 60 },
    })
    expect(put.body.result.position_json.layout[0]?.x).toBe(6)
    expect(put.body.result.charts).toEqual([1])
    expect(put.body.result.json_metadata).toMatchObject({
      refresh_frequency: 60,
      native_filter_configuration: [],
    })

    const filters = await send<{ result: Dashboard }>(
      'PUT',
      `/dashboard/${created.body.id}/filters`,
      {
        native_filter_configuration:
          db.dashboards.get(1)!.json_metadata.native_filter_configuration,
      },
    )
    expect(filters.body.result.json_metadata.native_filter_configuration).toHaveLength(3)
    expect(filters.body.result.json_metadata.refresh_frequency).toBe(60)

    const del = await fetch(`${BASE}/dashboard/${created.body.id}`, { method: 'DELETE' })
    expect(del.status).toBe(200)
    expect(db.charts.has(1)).toBe(true)
  })

  it('counts versions and rejects outdated writes, also after chart changes', async () => {
    const d = (await get<{ result: Dashboard }>('/dashboard/3')).body.result
    expect(d.version).toBe(1)
    const saved = await send<{ result: Dashboard }>('PUT', '/dashboard/3', {
      description: 'mine',
      version: 1,
    })
    expect(saved.body.result.version).toBe(2)
    const filters = await send<{ result: Dashboard }>('PUT', '/dashboard/3/filters', {
      native_filter_configuration: [],
      version: 2,
    })
    expect(filters.body.result.version).toBe(3)
    expect(
      (
        await send('PUT', '/dashboard/3/filters', {
          native_filter_configuration: [],
          version: 2,
        })
      ).status,
    ).toBe(409)

    // a chart appended by someone else is a change of the dashboard
    await send('POST', '/chart/', {
      slice_name: 'Appended',
      viz_type: 'bar',
      datasource_id: 1,
      datasource_type: 'table',
      params: { viz_type: 'bar', datasource: '1__table' },
      dashboards: [3],
    })
    expect(db.dashboards.get(3)!.version).toBe(4)
    const stale = await send<{ message: Record<string, string[]> }>('PUT', '/dashboard/3', {
      position_json: d.position_json,
      version: 3,
    })
    expect(stale.status).toBe(409)
    expect(stale.body.message.version).toEqual([
      'Dashboard was changed by someone else. Reload and try again.',
    ])
    expect(db.dashboards.get(3)!.position_json.items).toHaveLength(1)
    await fetch(`${BASE}/chart/1`, { method: 'DELETE' })
    expect(db.dashboards.get(1)!.version).toBe(2)
  })
})

describe('scenarios', () => {
  const body = JSON.stringify({
    datasource: { id: 1, type: 'table' },
    queries: [{ columns: [], metrics: ['count'], filters: [] }],
    result_format: 'json',
    result_type: 'full',
  })
  const post = () => fetch(`${BASE}/chart/data`, { method: 'POST', body })

  it('serverError once, then the real handler answers', async () => {
    server.use(serverError('/api/v1/chart/data', { once: true }))
    expect((await post()).status).toBe(500)
    expect((await post()).status).toBe(200)
  })

  it('networkError, emptyResult and validationError', async () => {
    server.use(networkError('/api/v1/chart/data', { once: true }))
    await expect(post()).rejects.toThrow()
    server.use(emptyResult({ once: true }))
    expect(
      ((await (await post()).json()) as { result: Array<{ rowcount: number }> }).result[0]
        ?.rowcount,
    ).toBe(0)
    server.use(validationError())
    expect((await post()).status).toBe(422)
  })
})
