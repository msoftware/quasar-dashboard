import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { useDashboardViewStore } from '../../src/stores'
import type { NativeFilter } from '../../src/types'
import { db, server } from '../setup/node'
import { BASE_URL, createTestContext } from './helpers'
import { registerTestPlugins } from './viz-helpers'

let seq = 0
beforeAll(registerTestPlugins)
beforeEach(() => {
  createTestContext()
})
afterEach(() => server.events.removeAllListeners())
const freshStore = () => useDashboardViewStore(`edit-${++seq}`)

describe('dashboard view store – guards before load', () => {
  it('all edit actions are no-ops without a loaded dashboard', async () => {
    const store = freshStore()
    expect(store.position).toBeNull()
    expect(store.metadata).toBeNull()
    expect(store.nativeFilters).toEqual([])
    expect(store.items).toEqual([])
    expect(store.dirty).toBe(false)
    expect(store.chartOf('chart-1')).toBeNull()
    expect(store.datasetOf(store.chartOf('chart-1'))).toBeNull()
    expect(store.queryContextFor('chart-1')).toBeNull()
    expect(store.filterStateOf('chart-1').extra).toEqual({ filters: [] })

    store.enterEdit()
    expect(store.editMode).toBe(false)
    expect(await store.addChart(1)).toBeNull()
    expect(store.addMarkdown('x')).toBeNull()
    store.removeItem('chart-1')
    store.updateLayout([])
    store.nudge('chart-1', { dx: 1 })
    store.undo()
    store.redo()
    store.updateProperties({ dashboard_title: 'x' })
    store.updateMetadata({ color_scheme: 'x' })
    expect(store.draftProperties).toBeNull()
    expect(store.draftMetadata).toBeNull()
    expect(await store.save()).toBeNull()
    await store.saveFilters([])
    expect(db.dashboards.get(1)!.json_metadata.native_filter_configuration).toHaveLength(3)
  })

  it('a chart that cannot be queried ends in "missing"', async () => {
    const store = freshStore()
    await store.refreshChart('chart-404')
    expect(store.itemState('chart-404').status).toBe('missing')
  })
})

describe('dashboard view store – reloading', () => {
  it('a second load starts from scratch (store outlives the component)', async () => {
    const store = freshStore()
    await store.load('web-traffic')
    await store.requestChart('chart-9')
    expect(store.itemState('chart-9').status).toBe('success')
    store.enterEdit()

    const reload = store.load('web-traffic')
    // items of the previous visit unmount while loading
    expect(store.dashboard).toBeNull()
    expect(store.editMode).toBe(false)
    await reload
    expect(store.itemState('chart-9')).toMatchObject({ status: 'idle', visible: false })
    // the remounted item requests its data again
    await store.requestChart('chart-9')
    expect(store.itemState('chart-9').status).toBe('success')
  })
})

describe('dashboard view store – edit details', () => {
  it('title overrides, markdown patches, unique ids, metadata color scheme and properties', async () => {
    const store = freshStore()
    await store.load('sales-overview')
    store.enterEdit()

    store.updateItem('chart-1', { titleOverride: '  Umsatz  ' })
    expect(store.items.find((i) => i.id === 'chart-1')).toMatchObject({ titleOverride: 'Umsatz' })
    store.updateItem('chart-1', { titleOverride: '   ' })
    expect(store.items.find((i) => i.id === 'chart-1')).not.toHaveProperty('titleOverride')
    store.updateItem('md-intro', { markdown: '# Hi', background: 'transparent' })
    expect(store.items.find((i) => i.id === 'md-intro')).toMatchObject({
      markdown: '# Hi',
      background: 'transparent',
    })
    // unchanged patch: no history entry
    const undoBefore = store.canUndo
    store.updateItem('md-intro', { markdown: '# Hi' })
    expect(store.canUndo).toBe(undoBefore)

    // the same chart twice gets a new item id; explicit drop position
    const id = await store.addChart(1, { x: 6, y: 2 })
    expect(id).not.toBe('chart-1')
    expect(id).toMatch(/^chart-1/)
    expect(store.position?.layout.find((l) => l.i === id)).toMatchObject({ x: 6, y: 2 })
    // a chart that is not part of the dashboard yet is fetched
    const other = await store.addChart(9)
    expect(other).toBe('chart-9')
    expect(store.chartOf('chart-9')?.id).toBe(9)

    store.updateMetadata({ color_scheme: 'warm' })
    expect(store.effectiveParams(store.chartOf('chart-1')!)).toMatchObject({ color_scheme: 'warm' })
    store.updateProperties({ dashboard_title: 'Renamed', css: '' })
    expect(store.properties?.dashboard_title).toBe('Renamed')
    expect(store.dirty).toBe(true)

    const saved = await store.save()
    expect(saved?.dashboard_title).toBe('Renamed')
    expect(saved?.json_metadata.color_scheme).toBe('warm')
    expect(store.editMode).toBe(false)
    expect(db.dashboards.get(1)!.position_json.items.map((i) => i.id)).toContain('chart-9')
  })

  it('undo/redo at the ends of the history change nothing', async () => {
    const store = freshStore()
    await store.load('web-traffic')
    store.enterEdit()
    const before = JSON.stringify(store.position)
    store.undo()
    store.redo()
    expect(JSON.stringify(store.position)).toBe(before)
    // identical layout from the grid: no history entry
    store.updateLayout(store.position!.layout.map((l) => ({ ...l })))
    expect(store.canUndo).toBe(false)
    store.removeItem('chart-9')
    expect(store.items).toHaveLength(1)
    store.undo()
    expect(store.items).toHaveLength(2)
    store.redo()
    expect(store.items).toHaveLength(1)
  })

  it('a keyboard move followed by the grid compaction is one undo step (G-22)', async () => {
    const store = freshStore()
    await store.load('web-traffic')
    store.enterEdit()
    const before = JSON.stringify(store.position!.layout)
    const id = store.position!.layout[0]!.i
    store.nudge(id, { dy: 1 })
    expect(store.canUndo).toBe(true)
    // the grid reports its compacted version of the given layout: no history entry
    store.updateLayout(
      store.position!.layout.map((l) => (l.i === id ? { ...l, y: l.y - 1 } : l)),
      { record: false },
    )
    expect(JSON.stringify(store.position!.layout)).toBe(before)
    store.undo()
    expect(store.canUndo).toBe(false)
    expect(JSON.stringify(store.position!.layout)).toBe(before)
  })

  it('compacting a saved layout with gaps is no unsaved change', async () => {
    const saved = [...db.dashboards.values()].find((d) => d.slug === 'web-traffic')!
    // a gap above chart-10 (e.g. left behind by another client); the grid closes it on mount
    saved.position_json.layout = saved.position_json.layout.map((l) =>
      l.i === 'chart-10' ? { ...l, y: 3 } : l,
    )
    const store = freshStore()
    await store.load('web-traffic')
    store.enterEdit()
    const compacted = store.position!.layout.map((l) => ({ ...l, y: 0 }))
    store.updateLayout(compacted, { record: false })
    expect(store.dirty).toBe(false)
    store.nudge('chart-10', { dy: 1 })
    expect(store.dirty).toBe(true)
    store.undo()
    expect(store.dirty).toBe(false)
    // saving stores the compacted layout
    await store.save()
    expect(db.dashboards.get(saved.id)!.position_json.layout.map((l) => l.y)).toEqual([0, 0])
  })

  it('a drop near the right edge keeps the new item inside the grid (G-15)', async () => {
    const store = freshStore()
    await store.load('web-traffic')
    store.enterEdit()
    const id = await store.addChart(1, { x: 11, y: 0 })
    expect(store.position?.layout.find((l) => l.i === id)).toMatchObject({ x: 6, w: 6 })
    const md = store.addMarkdown('x', { x: 10, y: 0 })
    expect(store.position?.layout.find((l) => l.i === md)).toMatchObject({ x: 8, w: 4 })
  })

  it('saving filters while editing updates the draft metadata and keeps applied values', async () => {
    const store = freshStore()
    await store.load('sales-overview')
    store.setFilterDraft('NATIVE_FILTER-region', ['EMEA'])
    await store.applyFilters()
    store.enterEdit()
    const filters = store.nativeFilters.filter((f) => f.id !== 'NATIVE_FILTER-timegrain')
    await store.saveFilters(filters)
    expect(store.draftMetadata?.native_filter_configuration).toHaveLength(2)
    expect(store.filterApplied).toEqual({
      'NATIVE_FILTER-region': ['EMEA'],
      'NATIVE_FILTER-time': 'No filter',
    })
  })

  it('defaultToFirstItem selects the first value (multi select → array)', async () => {
    const store = freshStore()
    await store.load('sales-overview')
    const region = structuredClone(store.nativeFilters[0]!) as NativeFilter
    region.controlValues = { ...region.controlValues, defaultToFirstItem: true, multiSelect: true }
    region.defaultDataMask = { filterState: { value: null } }
    await store.saveFilters([region])
    expect(store.filterApplied['NATIVE_FILTER-region']).toEqual(['AMER'])

    // values endpoint failing: the filter stays empty
    server.use(
      http.get(`${BASE_URL}/api/v1/dataset/:id/column/:col/values`, () =>
        HttpResponse.json({ message: 'boom' }, { status: 500 }),
      ),
    )
    const other = freshStore()
    await other.load('sales-overview')
    expect(other.filterApplied['NATIVE_FILTER-region']).toBeNull()
  })

  it('refreshAll respects immune charts and skips hidden items unless includeHidden', async () => {
    const store = freshStore()
    await store.load('web-traffic')
    await store.refreshAll()
    expect(store.itemState('chart-9').status).toBe('idle')
    await store.requestChart('chart-9')
    expect(store.itemState('chart-9').status).toBe('success')
    // a second request for a visible, loaded item does nothing
    await store.requestChart('chart-9')
    await store.refreshAll({ includeHidden: true, force: true })
    expect(store.itemState('chart-10').status).toBe('success')
    expect(store.lastRefreshed).toBeInstanceOf(Date)
  })
})
