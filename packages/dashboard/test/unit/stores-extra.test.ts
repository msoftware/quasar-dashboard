import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse, delay } from 'msw'
import { useChartStore, useDashboardStore, useExploreStore } from '../../src/stores'
import { db, server } from '../setup/node'
import { createTestContext } from './helpers'
import { registerTestPlugins } from './viz-helpers'

beforeAll(registerTestPlugins)
beforeEach(() => {
  createTestContext()
})

describe('explore store – edge cases', () => {
  it('a new chart without dataset: default viz, no query, save is rejected', async () => {
    const store = useExploreStore()
    await store.init({})
    expect(store.datasetId).toBeNull()
    expect(store.params.viz_type).toBe('table')
    expect(store.queryContext).toBeNull()
    await store.run()
    expect(store.status).toBe('idle')
    await store.fetchSamples()
    await store.fetchQuery()
    expect(store.samples).toBeNull()
    expect(store.queryText).toBeNull()
    await expect(store.save({ sliceName: 'x', asNew: false })).rejects.toThrow(
      'No dataset selected',
    )

    // picking a dataset afterwards initializes the controls for it
    expect(await store.changeDataset(1)).toEqual([])
    expect(store.params.datasource).toBe('1__table')
  })

  it('changing to the current or an unknown viz type is ignored; force run sends force: true', async () => {
    const store = useExploreStore()
    await store.init({ chartId: 1 })
    const before = JSON.stringify(store.params)
    store.changeVizType('bar')
    store.changeVizType('nope' as never)
    expect(JSON.stringify(store.params)).toBe(before)

    const bodies: Array<{ force?: boolean }> = []
    server.events.on('request:start', ({ request }) => {
      if (request.url.endsWith('/chart/data'))
        void request
          .clone()
          .json()
          .then((b) => bodies.push(b as { force?: boolean }))
    })
    await store.run({ force: true })
    expect(store.status).toBe('success')
    expect(bodies.at(-1)?.force).toBe(true)
    server.events.removeAllListeners()
  })

  it('the query tab is not fetched while the controls are invalid', async () => {
    const store = useExploreStore()
    await store.init({ chartId: 1 })
    store.setControl('metrics', [])
    expect(store.errors.length).toBeGreaterThan(0)
    await store.fetchQuery()
    expect(store.queryText).toBeNull()
  })

  it('save with dashboards links the chart; "save as" keeps the original', async () => {
    const store = useExploreStore()
    await store.init({ chartId: 2 })
    const copy = await store.save({ sliceName: '  Copy  ', asNew: true, dashboards: [2] })
    expect(copy.id).not.toBe(2)
    expect(copy.slice_name).toBe('Copy')
    expect(
      db.dashboards
        .get(2)!
        .position_json.items.some((i) => 'chartId' in i && i.chartId === copy.id),
    ).toBe(true)
    expect(store.dirty).toBe(false)
  })
})

describe('dashboard & chart list stores – edge cases', () => {
  it('a newer list request aborts the older one without error', async () => {
    const store = useDashboardStore()
    server.use(
      http.get('*/api/v1/dashboard/', async ({ request }) => {
        const q = new URL(request.url).searchParams.get('q') ?? ''
        if (q.includes('slow')) await delay(200)
        return HttpResponse.json({ count: 0, ids: [], result: [] })
      }),
    )
    const slow = store.fetchList({
      filters: [{ col: 'dashboard_title', opr: 'ct', value: 'slow' }],
    })
    await store.fetchList()
    await expect(slow).resolves.toBeUndefined()
    expect(store.error).toBeNull()
    expect(store.loading).toBe(false)
  })

  it('list errors are stored and rethrown', async () => {
    server.use(
      http.get('*/api/v1/dashboard/', () => HttpResponse.json({ message: 'x' }, { status: 500 })),
      http.get('*/api/v1/chart/', () => HttpResponse.json({ message: 'x' }, { status: 500 })),
    )
    const dashboards = useDashboardStore()
    await expect(dashboards.fetchList()).rejects.toMatchObject({ status: 500 })
    expect(dashboards.error?.status).toBe(500)
    const charts = useChartStore()
    await expect(charts.fetchList()).rejects.toMatchObject({ status: 500 })
    expect(charts.error?.status).toBe(500)
  })

  it('dashboard details are cached by id, slugs and force always fetch', async () => {
    const store = useDashboardStore()
    let gets = 0
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'GET' && /\/dashboard\/[^/?]+$/.test(new URL(request.url).pathname))
        gets += 1
    })
    await store.fetchOne(1)
    await store.fetchOne(1)
    expect(gets).toBe(1)
    await store.fetchOne('sales-overview')
    await store.fetchOne(1, { force: true })
    expect(gets).toBe(3)
    server.events.removeAllListeners()

    // toggling a dashboard that is only known in detail (not in the list)
    expect(store.list).toEqual([])
    await expect(store.togglePublished(1)).resolves.toBe(false)
    expect(store.byId.get(1)?.published).toBe(false)
  })

  it('duplicating a chart without name appends " (2)"', async () => {
    const store = useChartStore()
    const copy = await store.duplicate(1)
    expect(copy.slice_name).toBe(`${db.charts.get(1)!.slice_name} (2)`)
  })
})
