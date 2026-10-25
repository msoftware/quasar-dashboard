import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse, delay } from 'msw'
import { useChartStore, useExploreStore } from '../../src/stores'
import { db, server } from '../setup/node'
import { createTestContext } from './helpers'
import { registerTestPlugins } from './viz-helpers'

beforeAll(registerTestPlugins)
beforeEach(() => {
  createTestContext()
})

describe('explore store (U-28)', () => {
  it('is not dirty after loading a saved chart, becomes dirty on change and clean after save', async () => {
    const store = useExploreStore()
    await store.init({ chartId: 1 })
    expect(store.dirty).toBe(false)
    expect(store.sliceName).toBe('Revenue by Region')
    store.setControl('show_title', false)
    expect(store.dirty).toBe(true)
    store.setControl('show_title', true)
    expect(store.dirty).toBe(false)
    store.sliceName = 'Changed'
    expect(store.dirty).toBe(true)
    const saved = await store.save({ asNew: false, sliceName: 'Changed' })
    expect(saved.id).toBe(1)
    expect(store.dirty).toBe(false)
    expect(db.charts.get(1)?.slice_name).toBe('Changed')
    expect(db.charts.get(1)?.query_context?.queries).toHaveLength(1)
  })

  it('a new chart is dirty only once configured; "save as" creates a new chart and adds it to a dashboard', async () => {
    const store = useExploreStore()
    await store.init({ datasetId: 1, vizType: 'bar' })
    expect(store.params.datasource).toBe('1__table')
    expect(store.params.granularity_sqla).toBe('order_date')
    // opened from a dataset, nothing changed yet: leaving needs no confirmation
    expect(store.dirty).toBe(false)
    const limit = store.params.row_limit
    store.setControl('row_limit', 5)
    expect(store.dirty).toBe(true)
    store.setControl('row_limit', limit)
    expect(store.dirty).toBe(false)
    store.sliceName = 'My bar'
    expect(store.dirty).toBe(true)
    const created = await store.save({ asNew: true, sliceName: 'My bar', dashboards: [3] })
    expect(created.dashboards).toEqual([3])
    expect(db.dashboards.get(3)!.position_json.items).toEqual([
      { id: `chart-${created.id}`, type: 'chart', chartId: created.id },
    ])
    const charts = useChartStore()
    expect(charts.byId.get(created.id)?.slice_name).toBe('My bar')
  })

  it('choosing the first dataset of a new chart is no change; switching it later is', async () => {
    const store = useExploreStore()
    await store.init({})
    expect(store.dirty).toBe(false)
    await store.changeDataset(1)
    expect(store.params.datasource).toBe('1__table')
    expect(store.dirty).toBe(false)
    await store.changeDataset(2)
    expect(store.dirty).toBe(true)
  })

  it('marks results stale only for data controls (FR-EX-8)', async () => {
    const store = useExploreStore()
    await store.init({ chartId: 1 })
    expect(store.stale).toBe(false)
    await store.run()
    expect(store.status).toBe('success')
    expect(store.results[0]?.rowcount).toBeGreaterThan(0)
    expect(store.stale).toBe(false)
    const customize = [...store.customizeControls][0]!
    store.setControl(customize, !store.params[customize])
    expect(store.stale).toBe(false)
    store.setControl('row_limit', 5)
    expect(store.stale).toBe(true)
  })

  it('blocks running with validation errors (FR-EX-12)', async () => {
    const store = useExploreStore()
    await store.init({ chartId: 1 })
    store.setControl('metrics', [])
    expect(store.canRun).toBe(false)
    expect(store.errorsByControl.metrics?.[0]?.messageKey).toBe('validation.atLeastOne')
    await store.run()
    expect(store.status).toBe('idle')
  })

  it('aborts a running query when a new run starts (FR-GEN-5)', async () => {
    let calls = 0
    server.use(
      http.post('*/api/v1/chart/data', async () => {
        calls += 1
        if (calls === 1) await delay(300)
        return undefined
      }),
    )
    const store = useExploreStore()
    await store.init({ chartId: 1 })
    const first = store.run()
    store.setControl('row_limit', 3)
    const second = store.run()
    await Promise.all([first, second])
    expect(store.status).toBe('success')
    expect(store.lastRunParams?.row_limit).toBe(3)
  })

  it('records errors of failed runs', async () => {
    server.use(
      http.post('*/api/v1/chart/data', () =>
        HttpResponse.json({ message: 'boom' }, { status: 500 }),
      ),
    )
    const store = useExploreStore()
    await store.init({ chartId: 1 })
    await store.run()
    expect(store.status).toBe('error')
    expect(store.error?.status).toBe(500)
  })

  it('switching the dataset resets incompatible controls (FR-EX-1)', async () => {
    const store = useExploreStore()
    await store.init({ chartId: 1 })
    store.setControl('adhoc_filters', [{ col: 'region', op: '==', val: 'EMEA' }])
    const reset = await store.changeDataset(2)
    expect(reset).toContain('adhoc_filters')
    expect(store.params.adhoc_filters).toEqual([])
    expect(store.params.datasource).toBe('2__table')
    expect(store.params.granularity_sqla).toBe('ts')
  })

  it('switching the viz type keeps metrics, filters and time (FR-EX-2)', async () => {
    const store = useExploreStore()
    await store.init({ chartId: 1 })
    store.setControl('adhoc_filters', [{ col: 'region', op: '==', val: 'EMEA' }])
    store.setControl('time_range', 'Last year')
    const metricsBefore = store.params.metrics
    store.changeVizType('table')
    expect(store.params.viz_type).toBe('table')
    expect(store.params.metrics).toEqual(metricsBefore)
    expect(store.params.adhoc_filters).toEqual([{ col: 'region', op: '==', val: 'EMEA' }])
    expect(store.params.time_range).toBe('Last year')
  })

  it('loads samples and the query text', async () => {
    const store = useExploreStore()
    await store.init({ chartId: 1 })
    await store.fetchSamples()
    expect(store.samples?.rowcount).toBe(5000)
    expect(store.samples?.data).toHaveLength(100)
    await store.fetchQuery()
    expect(store.queryText).toMatch(/^SELECT/)
  })

  it('a slower earlier init does not replace the chart of a later one', async () => {
    server.use(
      http.get('*/api/v1/chart/1', async () => {
        await delay(200)
        return undefined
      }),
    )
    const store = useExploreStore()
    const first = store.init({ chartId: 1 })
    const second = store.init({ chartId: 2 })
    expect(await second).toBe(true)
    expect(await first).toBe(false)
    expect(store.chart?.id).toBe(2)
    expect(store.dirty).toBe(false)
    // no longer initializing: changes count as dirty
    store.setControl('show_title', false)
    expect(store.dirty).toBe(true)
  })

  it('a failing superseded init does not throw; changeDataset supersedes a running init', async () => {
    server.use(
      http.get('*/api/v1/chart/1', async () => {
        await delay(100)
        return HttpResponse.json({ message: 'gone' }, { status: 404 })
      }),
    )
    const store = useExploreStore()
    const first = store.init({ chartId: 1 })
    await store.init({ datasetId: 1 })
    await expect(first).resolves.toBe(false)
    expect(store.chart).toBeNull()

    const loading = store.init({ chartId: 2 })
    await store.changeDataset(2)
    expect(await loading).toBe(false)
    expect(store.datasetId).toBe(2)
    expect(store.chart).toBeNull()
    store.setControl('show_title', false)
    expect(store.dirty).toBe(true)
  })
})
