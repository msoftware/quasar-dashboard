import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { http, delay } from 'msw'
import {
  MAX_PARALLEL_REQUESTS,
  releaseDashboardViewStore,
  retainDashboardViewStore,
  useDashboardViewStore,
} from '../../src/stores'
import type { NativeFilter, QueryContext } from '../../src/types'
import { db, server } from '../setup/node'
import { createTestContext, flush } from './helpers'
import { registerTestPlugins } from './viz-helpers'

let seq = 0
beforeAll(registerTestPlugins)
beforeEach(() => {
  createTestContext()
})
afterEach(() => server.events.removeAllListeners())
// a fresh store id per test (store definitions are cached per dashboard key)
const freshStore = () => useDashboardViewStore(`test-${++seq}`)

function captureChartData(): QueryContext[] {
  const bodies: QueryContext[] = []
  server.events.on('request:start', ({ request }) => {
    if (request.url.endsWith('/chart/data'))
      void request
        .clone()
        .json()
        .then((b) => bodies.push(b as QueryContext))
  })
  return bodies
}

describe('dashboard view store – loading', () => {
  it('loads dashboard, charts, datasets and default filter values', async () => {
    const store = freshStore()
    await store.load('sales-overview')
    expect(store.dashboard?.id).toBe(1)
    expect(store.charts.size).toBe(8)
    expect(store.items).toHaveLength(10)
    expect(store.nativeFilters.map((f) => f.name)).toEqual(['Region', 'Zeitraum', 'Time Grain'])
    expect(store.filterApplied).toEqual({
      'NATIVE_FILTER-region': null,
      'NATIVE_FILTER-time': 'No filter',
      'NATIVE_FILTER-timegrain': null,
    })
    expect(store.refreshInterval).toBe(0)
  })

  it('removes orphaned layout entries on load (FR-PER-3)', async () => {
    db.dashboards.get(3)!.position_json.layout.push({ i: 'ghost', x: 0, y: 0, w: 2, h: 2 })
    const store = freshStore()
    await store.load(3)
    expect(store.position?.layout).toEqual([])
  })

  it('marks items of deleted charts as missing (FR-PER-2)', async () => {
    db.charts.delete(1)
    const store = freshStore()
    await store.load(1)
    expect(store.itemState('chart-1').status).toBe('missing')
  })

  it('limits concurrent /chart/data requests to 6 (FR-DB-6)', async () => {
    let active = 0
    let peak = 0
    server.use(
      http.post('*/api/v1/chart/data', async () => {
        active += 1
        peak = Math.max(peak, active)
        await delay(20)
        active -= 1
        return undefined
      }),
    )
    const store = freshStore()
    await store.load(1)
    await Promise.all(store.chartItems.map((i) => store.requestChart(i.id)))
    expect(peak).toBe(MAX_PARALLEL_REQUESTS)
    expect(store.chartItems.every((i) => store.itemState(i.id).status === 'success')).toBe(true)
  })
})

describe('dashboard view store – edit mode, undo/redo (U-27)', () => {
  it('moves an item, undoes and redoes, and saves x: 6 (FR-DB-3)', async () => {
    const store = freshStore()
    await store.load(1)
    store.enterEdit()
    expect(store.dirty).toBe(false)
    const layout = store.position!.layout.map((l) =>
      l.i === 'chart-1' ? { ...l, x: 6, y: 40 } : l,
    )
    store.updateLayout(layout)
    expect(store.dirty).toBe(true)
    expect(store.canUndo).toBe(true)
    store.undo()
    expect(store.position!.layout.find((l) => l.i === 'chart-1')?.x).toBe(0)
    expect(store.canRedo).toBe(true)
    store.redo()
    expect(store.position!.layout.find((l) => l.i === 'chart-1')?.x).toBe(6)

    // no-op updates do not create history entries
    store.updateLayout(store.position!.layout)
    store.undo()
    expect(store.position!.layout.find((l) => l.i === 'chart-1')?.x).toBe(0)
    store.redo()

    await store.save()
    expect(store.editMode).toBe(false)
    expect(db.dashboards.get(1)!.position_json.layout.find((l) => l.i === 'chart-1')).toMatchObject(
      { x: 6, y: 40 },
    )
  })

  it('keeps at least 20 undo steps', async () => {
    const store = freshStore()
    await store.load(3)
    store.enterEdit()
    for (let i = 0; i < 25; i += 1) store.addMarkdown(`# ${i}`)
    expect(store.items).toHaveLength(25)
    for (let i = 0; i < 25; i += 1) store.undo()
    expect(store.items).toHaveLength(0)
    for (let i = 0; i < 25; i += 1) store.redo()
    expect(store.items).toHaveLength(25)
  })

  it('adds charts with default sizes, edits items, nudges via keyboard and discards', async () => {
    const store = freshStore()
    await store.load(3)
    store.enterEdit()
    const big = await store.addChart(4)
    const bar = await store.addChart(1)
    const md = store.addMarkdown('hello')
    expect(store.position!.layout.find((l) => l.i === big)).toMatchObject({
      x: 0,
      y: 0,
      w: 3,
      h: 4,
    })
    expect(store.position!.layout.find((l) => l.i === bar)).toMatchObject({
      x: 0,
      y: 4,
      w: 6,
      h: 8,
    })
    expect(store.position!.layout.find((l) => l.i === md)).toMatchObject({ w: 4, h: 4 })
    store.updateItem(bar!, { titleOverride: '  Custom  ' })
    expect(store.items.find((i) => i.id === bar)).toMatchObject({ titleOverride: 'Custom' })
    store.updateItem(md!, { markdown: 'changed', background: 'transparent' })
    expect(store.items.find((i) => i.id === md)).toMatchObject({
      markdown: 'changed',
      background: 'transparent',
    })
    store.nudge(bar!, { dx: 20 })
    expect(store.position!.layout.find((l) => l.i === bar)?.x).toBe(6) // clamped to 12 - w
    store.nudge(bar!, { dw: -10, dh: 1 })
    expect(store.position!.layout.find((l) => l.i === bar)).toMatchObject({ w: 2, h: 9 })
    store.removeItem(md!)
    expect(store.items.some((i) => i.id === md)).toBe(false)
    store.discardEdit()
    expect(store.items).toHaveLength(0)
    expect(store.editMode).toBe(false)
  })
})

describe('dashboard view store – native filters (U-29, U-30)', () => {
  it('applies select filters only after "apply" and only to charts in scope', async () => {
    const bodies = captureChartData()
    const store = freshStore()
    await store.load(1)
    // exclude chart 3 from the region filter scope
    const filters = structuredClone(store.nativeFilters)
    filters[0]!.scope.excluded = [3]
    await store.saveFilters(filters)
    await Promise.all(store.chartItems.map((i) => store.requestChart(i.id)))
    server.events.removeAllListeners()
    const reqs = captureChartData()

    store.setFilterDraft('NATIVE_FILTER-region', ['EMEA'])
    expect(store.filtersPending).toBe(true)
    expect(store.filterStateOf('chart-1').applied).toHaveLength(0)
    await store.applyFilters()
    await flush()
    expect(store.filtersPending).toBe(false)
    expect(store.filterStateOf('chart-1').extra.filters).toEqual([
      { col: 'region', op: 'IN', val: ['EMEA'], isExtra: true },
    ])
    expect(store.filterStateOf('chart-3').applied).toHaveLength(0)
    // only the charts whose filters changed were reloaded (7 of 8)
    expect(reqs).toHaveLength(7)
    expect(reqs.every((b) => JSON.stringify(b.queries[0]?.filters).includes('EMEA'))).toBe(true)
    expect(bodies.length).toBeGreaterThan(0)
  })

  it('rejects filters whose column is not part of the chart dataset', async () => {
    const store = freshStore()
    await store.load(2) // web traffic charts
    const filters: NativeFilter[] = [
      {
        id: 'NATIVE_FILTER-r',
        name: 'Region',
        filterType: 'filter_select',
        targets: [{ datasetId: 1, column: { name: 'region' } }],
        controlValues: { multiSelect: true },
        defaultDataMask: { filterState: { value: ['EMEA'] } },
        cascadeParentIds: [],
        scope: { rootPath: ['ROOT_ID'], excluded: [] },
      },
    ]
    await store.saveFilters(filters)
    const state = store.filterStateOf('chart-9')
    expect(state.applied).toEqual([])
    expect(state.rejected).toEqual([
      { filterId: 'NATIVE_FILTER-r', name: 'Region', reason: 'dataset_mismatch' },
    ])
  })

  it('blocks charts in scope while a required filter is empty (U-30, FR-NF-4)', async () => {
    const store = freshStore()
    await store.load(1)
    const filters = structuredClone(store.nativeFilters)
    filters[0]!.controlValues.enableEmptyFilter = true
    filters[0]!.scope.excluded = [4]
    await store.saveFilters(filters)
    await store.requestChart('chart-1')
    await store.requestChart('chart-4')
    expect(store.itemState('chart-1').status).toBe('blocked')
    expect(store.filterStateOf('chart-1').missingRequired).toEqual([
      { filterId: 'NATIVE_FILTER-region', name: 'Region' },
    ])
    expect(store.itemState('chart-4').status).toBe('success')

    store.setFilterDraft('NATIVE_FILTER-region', ['APAC'])
    await store.applyFilters()
    expect(store.itemState('chart-1').status).toBe('success')
  })

  it('time filters override time_range; reset restores defaults', async () => {
    const bodies = captureChartData()
    const store = freshStore()
    await store.load(1)
    store.setFilterDraft('NATIVE_FILTER-time', 'Last quarter')
    store.setFilterDraft('NATIVE_FILTER-timegrain', 'P1W')
    await store.applyFilters()
    await store.refreshChart('chart-2')
    await flush()
    const last = bodies.at(-1)!
    expect(last.queries[0]).toMatchObject({ time_range: 'Last quarter', time_grain: 'P1W' })
    await store.resetFilters()
    expect(store.filterApplied['NATIVE_FILTER-time']).toBe('No filter')
  })

  it('a time grain counts only for charts with a time axis (H-43)', async () => {
    const store = freshStore()
    await store.load(1)
    store.setFilterDraft('NATIVE_FILTER-timegrain', 'P1Y')
    await store.applyFilters()
    // line over order_date: applied
    const line = store.filterStateOf('chart-2')
    expect(line.extra.time_grain).toBe('P1Y')
    expect(line.applied.map((a) => a.filterId)).toContain('NATIVE_FILTER-timegrain')
    // bar by region: not applicable, and the query stays unchanged (no reload)
    const bar = store.filterStateOf('chart-1')
    expect(bar.extra.time_grain).toBeUndefined()
    expect(bar.rejected).toEqual([
      { filterId: 'NATIVE_FILTER-timegrain', name: 'Time Grain', reason: 'no_time_axis' },
    ])
  })

  it('respects timed_refresh_immune_slices and sends force: true for auto refresh', async () => {
    const bodies = captureChartData()
    const store = freshStore()
    await store.load(2)
    await Promise.all(store.chartItems.map((i) => store.requestChart(i.id)))
    store.enterEdit()
    store.updateMetadata({ timed_refresh_immune_slices: [10] })
    await store.save()
    await flush()
    const before = bodies.length
    await store.refreshAll({ force: true, respectImmune: true })
    await flush()
    const after = bodies.slice(before)
    expect(after).toHaveLength(1)
    expect(after[0]?.force).toBe(true)
    expect(store.lastRefreshed).toBeInstanceOf(Date)
  })
})

describe('dashboard view store – lifecycle', () => {
  it('release frees the store after the last user; a later retain starts empty', async () => {
    const key = `lifecycle-${++seq}`
    const a = retainDashboardViewStore(key)
    const b = retainDashboardViewStore(key)
    expect(b).toBe(a)
    await a.load('web-traffic')
    expect(a.dashboard).not.toBeNull()
    releaseDashboardViewStore(key)
    // still used by the second component
    expect(useDashboardViewStore(key)).toBe(a)
    expect(a.dashboard).not.toBeNull()
    releaseDashboardViewStore(key)
    const fresh = retainDashboardViewStore(key)
    expect(fresh).not.toBe(a)
    expect(fresh.dashboard).toBeNull()
    expect(Object.keys(fresh.chartStates)).toHaveLength(0)
    releaseDashboardViewStore(key)
  })
})
