import { beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { serverError } from '@jentsch/mock-backend/scenarios'
import { useChartStore, useDashboardStore, useDatasetStore } from '../../src/stores'
import { db, server } from '../setup/node'
import { createTestContext } from './helpers'

beforeEach(() => {
  createTestContext()
})

describe('dataset store', () => {
  it('lists, caches details and loads column values', async () => {
    const store = useDatasetStore()
    await store.fetchList({ order_column: 'table_name', order_direction: 'asc' })
    expect(store.list.map((d) => d.table_name)).toEqual([
      'employees',
      'inventory',
      'sales',
      'web_traffic',
    ])
    expect(store.count).toBe(4)

    let calls = 0
    server.events.on('request:start', () => (calls += 1))
    const [a, b] = await Promise.all([store.fetchOne(1), store.fetchOne(1)])
    expect(a).toBe(b)
    await store.fetchOne(1)
    expect(calls).toBe(1)
    server.events.removeAllListeners()

    expect(await store.fetchColumnValues(1, 'region', 'am')).toEqual(['AMER', 'LATAM'])
    expect(
      await store.fetchColumnValues(1, 'country', '', {
        filters: [{ col: 'region', op: '==', val: 'AMER' }],
      }),
    ).toEqual(['Canada', 'United States'])
  })
})

describe('chart store CRUD (U-26)', () => {
  it('creates, updates, duplicates and removes charts pessimistically', async () => {
    const store = useChartStore()
    await store.fetchList({ page_size: 100 })
    expect(store.count).toBe(10)
    const created = await store.create({
      slice_name: 'New',
      viz_type: 'table',
      datasource_id: 1,
      datasource_type: 'table',
      params: { viz_type: 'table', datasource: '1__table' },
    })
    expect(store.list[0]?.id).toBe(created.id)
    expect(store.count).toBe(11)
    const updated = await store.update(created.id, { slice_name: 'Renamed' })
    expect(updated.slice_name).toBe('Renamed')
    expect(store.byId.get(created.id)?.slice_name).toBe('Renamed')
    const copy = await store.duplicate(created.id, 'Copy of Renamed')
    expect(copy.slice_name).toBe('Copy of Renamed')
    expect(db.charts.get(copy.id)?.params).toEqual(db.charts.get(created.id)?.params)
    await store.remove(created.id)
    expect(store.byId.has(created.id)).toBe(false)
    expect(db.charts.has(created.id)).toBe(false)
  })

  it('keeps state unchanged when the server rejects (pessimistic)', async () => {
    const store = useChartStore()
    await store.fetchList({ page_size: 100 })
    server.use(serverError('/api/v1/chart/1', { method: 'delete' }))
    await expect(store.remove(1)).rejects.toMatchObject({ status: 500 })
    expect(store.list.some((c) => c.id === 1)).toBe(true)
  })
})

describe('dashboard store CRUD (U-26)', () => {
  it('creates, duplicates (copying layout & metadata), updates filters and removes', async () => {
    const store = useDashboardStore()
    await store.fetchList()
    expect(store.count).toBe(3)
    const created = await store.create({ dashboard_title: 'Mine', slug: 'mine' })
    expect(store.list[0]?.dashboard_title).toBe('Mine')
    const copy = await store.duplicate(1, 'Kopie von Sales Overview')
    expect(copy.dashboard_title).toBe('Kopie von Sales Overview')
    expect(copy.position_json).toEqual(db.dashboards.get(1)?.position_json)
    expect(copy.json_metadata.native_filter_configuration).toHaveLength(3)
    expect(copy.slug).toBeNull()
    const filtered = await store.updateFilters(created.id, [])
    expect(filtered.json_metadata.native_filter_configuration).toEqual([])
    await store.remove(created.id)
    expect(db.dashboards.has(created.id)).toBe(false)
  })

  it('toggles "published" optimistically and rolls back on failure (FR-PER-1)', async () => {
    const store = useDashboardStore()
    await store.fetchList()
    const before = store.list.find((d) => d.id === 3)?.published
    expect(before).toBe(false)

    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    server.use(
      http.put('*/api/v1/dashboard/3', async () => {
        await gate
        return HttpResponse.json({ message: 'nope' }, { status: 500 })
      }),
    )
    const pending = store.togglePublished(3)
    // optimistic: flipped before the server answered
    expect(store.list.find((d) => d.id === 3)?.published).toBe(true)
    release()
    await expect(pending).rejects.toMatchObject({ status: 500 })
    expect(store.list.find((d) => d.id === 3)?.published).toBe(false)

    server.resetHandlers()
    await expect(store.togglePublished(3)).resolves.toBe(true)
    expect(db.dashboards.get(3)?.published).toBe(true)
  })
})
