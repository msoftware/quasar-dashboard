import { describe, expect, it } from 'vitest'
import {
  addUnits,
  formatUtc,
  isValidTimeRange,
  parseTimeRange,
  TimeRangeError,
} from '../src/shared/time-range'

const NOW = new Date('2026-06-30T13:45:10Z')
const iso = (d: Date | null) => d?.toISOString() ?? null
const range = (expr: string | null | undefined) => {
  const r = parseTimeRange(expr, NOW)
  return [iso(r.since), iso(r.until)]
}

describe('parseTimeRange', () => {
  // U-01
  it('returns an open interval for "No filter", empty and null', () => {
    expect(range('No filter')).toEqual([null, null])
    expect(range('no filter')).toEqual([null, null])
    expect(range('')).toEqual([null, null])
    expect(range(null)).toEqual([null, null])
    expect(range(undefined)).toEqual([null, null])
  })

  // U-02
  it('resolves "Last <unit>" presets relative to today (UTC midnight)', () => {
    expect(range('Last day')).toEqual(['2026-06-29T00:00:00.000Z', '2026-06-30T00:00:00.000Z'])
    expect(range('Last week')).toEqual(['2026-06-23T00:00:00.000Z', '2026-06-30T00:00:00.000Z'])
    expect(range('Last month')).toEqual(['2026-05-30T00:00:00.000Z', '2026-06-30T00:00:00.000Z'])
    expect(range('Last quarter')).toEqual(['2026-03-30T00:00:00.000Z', '2026-06-30T00:00:00.000Z'])
    expect(range('Last year')).toEqual(['2025-06-30T00:00:00.000Z', '2026-06-30T00:00:00.000Z'])
  })

  // U-03
  it('resolves "Last/Next <n> <unit>"; sub-day units are relative to now', () => {
    expect(range('Last 3 days')).toEqual(['2026-06-27T00:00:00.000Z', '2026-06-30T00:00:00.000Z'])
    expect(range('Last 2 hours')).toEqual(['2026-06-30T11:45:10.000Z', '2026-06-30T13:45:10.000Z'])
    expect(range('Last 30 minutes')).toEqual([
      '2026-06-30T13:15:10.000Z',
      '2026-06-30T13:45:10.000Z',
    ])
    expect(range('Last 10 seconds')).toEqual([
      '2026-06-30T13:45:00.000Z',
      '2026-06-30T13:45:10.000Z',
    ])
    expect(range('Last 2 weeks')).toEqual(['2026-06-16T00:00:00.000Z', '2026-06-30T00:00:00.000Z'])
    expect(range('Last 6 months')).toEqual(['2025-12-30T00:00:00.000Z', '2026-06-30T00:00:00.000Z'])
    expect(range('Last 2 years')).toEqual(['2024-06-30T00:00:00.000Z', '2026-06-30T00:00:00.000Z'])
    expect(range('Next 7 days')).toEqual(['2026-06-30T00:00:00.000Z', '2026-07-07T00:00:00.000Z'])
    expect(range('next 1 hour')).toEqual(['2026-06-30T13:45:10.000Z', '2026-06-30T14:45:10.000Z'])
  })

  // U-04
  it('resolves explicit ranges with ISO, today, now and relative sides', () => {
    expect(range('2024-01-01 : 2024-06-30')).toEqual([
      '2024-01-01T00:00:00.000Z',
      '2024-06-30T00:00:00.000Z',
    ])
    expect(range('2024-01-01T10:30:00 : now')).toEqual([
      '2024-01-01T10:30:00.000Z',
      '2026-06-30T13:45:10.000Z',
    ])
    expect(range('2024-01-01T10:30:00+02:00 : today')).toEqual([
      '2024-01-01T08:30:00.000Z',
      '2026-06-30T00:00:00.000Z',
    ])
    expect(range('7 days ago : today')).toEqual([
      '2026-06-23T00:00:00.000Z',
      '2026-06-30T00:00:00.000Z',
    ])
    expect(range('1 year ago : 1 month ago')).toEqual([
      '2025-06-30T00:00:00.000Z',
      '2026-05-30T00:00:00.000Z',
    ])
    expect(range('3 hours ago : now')).toEqual([
      '2026-06-30T10:45:10.000Z',
      '2026-06-30T13:45:10.000Z',
    ])
  })

  // U-05
  it('supports open sides and rejects invalid expressions', () => {
    expect(range('2025-01-01 : ')).toEqual(['2025-01-01T00:00:00.000Z', null])
    expect(range(' : 2025-01-01')).toEqual([null, '2025-01-01T00:00:00.000Z'])
    expect(range(':')).toEqual([null, null])
    for (const bad of [
      'Yesterday',
      'Last 0 days',
      'Last 3 fortnights',
      '2024-13-45 : now',
      'now : 2020-01-01',
      '2024-01-01',
    ]) {
      expect(() => parseTimeRange(bad, NOW), bad).toThrow(TimeRangeError)
      expect(isValidTimeRange(bad, NOW)).toBe(false)
    }
    expect(isValidTimeRange('Last week')).toBe(true)
  })

  it('clamps month arithmetic to the end of month and formats UTC dates', () => {
    expect(addUnits(new Date('2026-03-31T00:00:00Z'), -1, 'month').toISOString()).toBe(
      '2026-02-28T00:00:00.000Z',
    )
    expect(addUnits(new Date('2024-02-29T00:00:00Z'), 1, 'year').toISOString()).toBe(
      '2025-02-28T00:00:00.000Z',
    )
    expect(formatUtc(new Date('2026-01-02T00:00:00Z'))).toBe('2026-01-02')
    expect(formatUtc(new Date('2026-01-02T03:04:05Z'))).toBe('2026-01-02T03:04:05')
  })
})
