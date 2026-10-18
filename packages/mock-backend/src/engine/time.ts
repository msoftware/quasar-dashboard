import type { TimeGrain } from '../contract'

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

function floorTo(ms: number, size: number): number {
  return Math.floor(ms / size) * size
}

/**
 * Truncates an epoch-ms timestamp to the start of its time grain bucket (UTC).
 * Weeks start on Monday, `P3M` are calendar quarters.
 */
export function truncateToGrain(ms: number, grain: TimeGrain): number {
  switch (grain) {
    case 'PT1S':
      return floorTo(ms, SECOND)
    case 'PT1M':
      return floorTo(ms, MINUTE)
    case 'PT5M':
      return floorTo(ms, 5 * MINUTE)
    case 'PT15M':
      return floorTo(ms, 15 * MINUTE)
    case 'PT30M':
      return floorTo(ms, 30 * MINUTE)
    case 'PT1H':
      return floorTo(ms, HOUR)
    case 'P1D':
      return floorTo(ms, DAY)
    case 'P1W': {
      const day = floorTo(ms, DAY)
      const weekday = (new Date(day).getUTCDay() + 6) % 7 // Monday = 0
      return day - weekday * DAY
    }
    case 'P1M': {
      const d = new Date(ms)
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)
    }
    case 'P3M': {
      const d = new Date(ms)
      return Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1)
    }
    case 'P1Y': {
      const d = new Date(ms)
      return Date.UTC(d.getUTCFullYear(), 0, 1)
    }
  }
}

/** SQL-ish `date_trunc` unit for the pseudo SQL. */
export const GRAIN_SQL: Record<TimeGrain, string> = {
  PT1S: 'second',
  PT1M: 'minute',
  PT5M: '5 minutes',
  PT15M: '15 minutes',
  PT30M: '30 minutes',
  PT1H: 'hour',
  P1D: 'day',
  P1W: 'week',
  P1M: 'month',
  P3M: 'quarter',
  P1Y: 'year',
}

export const VALID_GRAINS = new Set<string>(Object.keys(GRAIN_SQL))
