import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useAutoRefresh } from '../../src/composables/useAutoRefresh'

class FakeDocument {
  visibilityState: DocumentVisibilityState = 'visible'
  private listeners = new Set<() => void>()
  addEventListener(_type: string, fn: () => void) {
    this.listeners.add(fn)
  }
  removeEventListener(_type: string, fn: () => void) {
    this.listeners.delete(fn)
  }
  setVisibility(state: DocumentVisibilityState) {
    this.visibilityState = state
    this.listeners.forEach((fn) => fn())
  }
  get listenerCount() {
    return this.listeners.size
  }
}

describe('useAutoRefresh (U-31, FR-REF-3)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-06-30T00:00:00Z'))
  })
  afterEach(() => vi.useRealTimers())

  it('runs exactly 3 cycles in 35 s with a 10 s interval', async () => {
    const doc = new FakeDocument()
    const callback = vi.fn(() => Promise.resolve())
    const scope = effectScope()
    const r = scope.run(() => useAutoRefresh(10, callback, { document: doc }))!
    await vi.advanceTimersByTimeAsync(35_000)
    expect(callback).toHaveBeenCalledTimes(3)
    expect(r.cycles.value).toBe(3)
    expect(r.lastRefreshed.value?.toISOString()).toBe('2026-06-30T00:00:30.000Z')
    scope.stop()
  })

  it('waits for the callback before scheduling the next cycle (setTimeout chain)', async () => {
    const doc = new FakeDocument()
    let finish: () => void = () => {}
    const callback = vi.fn(() => new Promise<void>((r) => (finish = r)))
    const scope = effectScope()
    scope.run(() => useAutoRefresh(10, callback, { document: doc }))
    await vi.advanceTimersByTimeAsync(10_000)
    expect(callback).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(30_000) // requests still running
    expect(callback).toHaveBeenCalledTimes(1)
    finish()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(callback).toHaveBeenCalledTimes(2)
    scope.stop()
  })

  it('runs 0 cycles while hidden and refreshes immediately when visible and overdue', async () => {
    const doc = new FakeDocument()
    doc.visibilityState = 'hidden'
    const callback = vi.fn(() => Promise.resolve())
    const scope = effectScope()
    scope.run(() => useAutoRefresh(10, callback, { document: doc }))
    await vi.advanceTimersByTimeAsync(35_000)
    expect(callback).toHaveBeenCalledTimes(0)
    doc.setVisibility('visible')
    await vi.advanceTimersByTimeAsync(0)
    expect(callback).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(callback).toHaveBeenCalledTimes(2)
    scope.stop()
  })

  it('does not refresh on visibility if not overdue, reacts to interval changes and cleans up', async () => {
    const doc = new FakeDocument()
    const interval = ref(10)
    const callback = vi.fn(() => Promise.resolve())
    const scope = effectScope()
    scope.run(() => useAutoRefresh(interval, callback, { document: doc }))
    await vi.advanceTimersByTimeAsync(5_000)
    doc.setVisibility('hidden')
    doc.setVisibility('visible')
    await vi.advanceTimersByTimeAsync(0)
    expect(callback).toHaveBeenCalledTimes(0)
    interval.value = 0
    await nextTick()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(callback).toHaveBeenCalledTimes(0)
    interval.value = 30
    await nextTick()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(callback).toHaveBeenCalledTimes(1)
    expect(doc.listenerCount).toBe(1)
    scope.stop()
    expect(doc.listenerCount).toBe(0)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(callback).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})
