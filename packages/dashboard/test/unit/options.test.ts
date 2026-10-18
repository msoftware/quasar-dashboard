import { describe, expect, it } from 'vitest'
import { DEFAULT_REFRESH_INTERVALS } from '../../src/keys'
import { resolveOptions } from '../../src/options'

describe('plugin options', () => {
  it('applies defaults', () => {
    const o = resolveOptions({ baseUrl: '' })
    expect(o).toMatchObject({
      baseUrl: '',
      apiPrefix: '/api/v1',
      requestTimeoutMs: 30000,
      defaultRowLimit: 10000,
      refreshIntervals: [10, 30, 60, 300, 1800, 3600, 21600, 43200, 86400],
    })
    expect(o.now()).toBeInstanceOf(Date)
  })

  it('a configured refresh interval list replaces the defaults (FR-REF-1)', () => {
    const o = resolveOptions({ baseUrl: 'https://x', refreshIntervals: [15, 0, -1, 120] })
    expect(o.refreshIntervals).toEqual([15, 120])
    expect(o.refreshIntervals).not.toEqual(expect.arrayContaining(DEFAULT_REFRESH_INTERVALS))
    expect(resolveOptions({ baseUrl: '', refreshIntervals: [] }).refreshIntervals).toEqual(
      DEFAULT_REFRESH_INTERVALS,
    )
  })

  it('accepts an injected clock', () => {
    const fixed = new Date('2026-06-30T00:00:00Z')
    expect(resolveOptions({ baseUrl: '', now: () => fixed }).now()).toBe(fixed)
  })
})
