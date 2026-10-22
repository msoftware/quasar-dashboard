import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { ApiError } from '../../src/api'
import { errorMessage } from '../../src/components/common/error-message'
import { useDashboardViewStore, useExploreStore } from '../../src/stores'
import { db, server } from '../setup/node'
import { createTestContext } from './helpers'
import { registerTestPlugins } from './viz-helpers'

let seq = 0
beforeAll(registerTestPlugins)
beforeEach(() => {
  createTestContext()
})
afterEach(() => server.events.removeAllListeners())
const freshStore = () => useDashboardViewStore(`locking-${++seq}`)

/** Bodies of all PUT requests sent during the test. */
function capturePuts(): Record<string, unknown>[] {
  const bodies: Record<string, unknown>[] = []
  server.events.on('request:start', async ({ request }) => {
    if (request.method === 'PUT') bodies.push(await request.clone().json())
  })
  return bodies
}

const t = (key: string) => key

describe('optimistic locking – dashboard view', () => {
  it('saving the edit mode sends the loaded version and keeps the new one', async () => {
    const puts = capturePuts()
    const store = freshStore()
    await store.load('web-traffic')
    expect(store.dashboard!.version).toBe(1)
    store.enterEdit()
    store.updateProperties({ dashboard_title: 'Mine' })
    const saved = await store.save()
    expect(puts.at(-1)).toMatchObject({ version: 1, dashboard_title: 'Mine' })
    expect(saved!.version).toBe(2)
    expect(store.dashboard!.version).toBe(2)
  })

  it('saving filters advances the version, so a later save is not refused', async () => {
    const puts = capturePuts()
    const store = freshStore()
    await store.load('web-traffic')
    store.enterEdit()
    await store.saveFilters([])
    expect(puts.at(-1)).toMatchObject({ native_filter_configuration: [], version: 1 })
    expect(store.dashboard!.version).toBe(2)
    store.updateProperties({ dashboard_title: 'After filters' })
    expect((await store.save())!.version).toBe(3)
    expect(puts.at(-1)).toMatchObject({ version: 2 })
  })

  it('a save based on a stale version is refused with 409 and changes nothing', async () => {
    const store = freshStore()
    await store.load('web-traffic')
    const id = store.dashboard!.id
    db.dashboards.get(id)!.version = 7 // someone else saved meanwhile
    store.enterEdit()
    store.updateProperties({ dashboard_title: 'Mine' })
    const error = await store.save().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(409)
    expect((error as ApiError).fieldErrors.version).toHaveLength(1)
    expect(errorMessage(error, t)).toBe('qd.errors.staleVersion')
    expect(db.dashboards.get(id)!.dashboard_title).not.toBe('Mine')
    // the edit mode stays open, nothing is lost
    expect(store.editMode).toBe(true)
    expect(store.draftProperties!.dashboard_title).toBe('Mine')
  })

  it('saving filters on a stale version is refused with 409', async () => {
    const store = freshStore()
    await store.load('web-traffic')
    db.dashboards.get(store.dashboard!.id)!.version = 7
    await expect(store.saveFilters([])).rejects.toMatchObject({ status: 409 })
  })
})

describe('optimistic locking – chart builder', () => {
  it('overwriting sends the version of the loaded chart', async () => {
    const puts = capturePuts()
    const store = useExploreStore()
    await store.init({ chartId: 1 })
    const saved = await store.save({ asNew: false, sliceName: 'Changed' })
    expect(puts.at(-1)).toMatchObject({ slice_name: 'Changed', version: 1 })
    expect(saved.version).toBe(2)
  })

  it('overwriting a chart someone else changed is refused with 409', async () => {
    const store = useExploreStore()
    await store.init({ chartId: 1 })
    db.charts.get(1)!.version = 5
    const error = await store.save({ asNew: false, sliceName: 'Changed' }).catch((e: unknown) => e)
    expect((error as ApiError).status).toBe(409)
    expect(errorMessage(error, t)).toBe('qd.errors.staleVersion')
    expect(db.charts.get(1)!.slice_name).toBe('Revenue by Region')
  })

  it('"save as" creates a new chart without a version check', async () => {
    const puts = capturePuts()
    const store = useExploreStore()
    await store.init({ chartId: 1 })
    db.charts.get(1)!.version = 5
    const created = await store.save({ asNew: true, sliceName: 'Copy' })
    expect(created.version).toBe(1)
    expect(puts).toEqual([])
  })
})

describe('errorMessage – conflicts', () => {
  it('distinguishes a stale version from other conflicts', () => {
    const stale = new ApiError(409, { message: { version: ['changed'] } }, 'changed')
    const slug = new ApiError(409, { message: { slug: ['taken'] } }, 'taken')
    expect(errorMessage(stale, t)).toBe('qd.errors.staleVersion')
    expect(errorMessage(slug, t)).toBe('qd.errors.conflict')
  })
})
