/**
 * Time range grammar shared by the client (labels/preview) and the mock backend (filtering).
 *
 * - `No filter` (also empty string / null)
 * - `Last day|week|month|quarter|year`
 * - `Last <n> <seconds|minutes|hours|days|weeks|months|years>`
 * - `Next <n> <unit>`
 * - `<since> : <until>`; each side is ISO-8601, `today`, `now`, `<n> <unit> ago`, `<n> <unit> later`
 *   or empty (open).
 *
 * Intervals are half-open: `[since, until)`. All calculations are in UTC.
 * Anchor: sub-day units (`seconds|minutes|hours`) are relative to `now`, all other units to
 * `today` (UTC midnight of `now`). "Last week" therefore is `[today − 7d, today)`.
 *
 * This module must stay dependency free: it is bundled into the library.
 */

export interface TimeRangeBounds {
  since: Date | null
  until: Date | null
}

export type TimeUnit = 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year'

export class TimeRangeError extends Error {
  constructor(public readonly expression: string) {
    super(`Invalid time range: "${expression}"`)
    this.name = 'TimeRangeError'
  }
}

export const NO_FILTER = 'No filter'
export const LAST_PRESETS = [
  'Last day',
  'Last week',
  'Last month',
  'Last quarter',
  'Last year',
] as const
export const RANGE_SEPARATOR = ' : '

const UNIT_ALIASES: Record<string, TimeUnit> = {
  s: 'second',
  sec: 'second',
  second: 'second',
  seconds: 'second',
  min: 'minute',
  minute: 'minute',
  minutes: 'minute',
  h: 'hour',
  hour: 'hour',
  hours: 'hour',
  d: 'day',
  day: 'day',
  days: 'day',
  w: 'week',
  week: 'week',
  weeks: 'week',
  month: 'month',
  months: 'month',
  quarter: 'quarter',
  quarters: 'quarter',
  y: 'year',
  year: 'year',
  years: 'year',
}

export function parseUnit(raw: string): TimeUnit | null {
  return UNIT_ALIASES[raw.trim().toLowerCase()] ?? null
}

const DAY_MS = 86_400_000

/** UTC midnight of the given instant. */
export function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

function daysInUtcMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
}

function addMonths(d: Date, months: number): Date {
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth() + months
  const targetYear = y + Math.floor(m / 12)
  const targetMonth = ((m % 12) + 12) % 12
  const day = Math.min(d.getUTCDate(), daysInUtcMonth(targetYear, targetMonth))
  return new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      day,
      d.getUTCHours(),
      d.getUTCMinutes(),
      d.getUTCSeconds(),
      d.getUTCMilliseconds(),
    ),
  )
}

/** Adds `n` units (may be negative) to `d` in UTC. */
export function addUnits(d: Date, n: number, unit: TimeUnit): Date {
  switch (unit) {
    case 'second':
      return new Date(d.getTime() + n * 1000)
    case 'minute':
      return new Date(d.getTime() + n * 60_000)
    case 'hour':
      return new Date(d.getTime() + n * 3_600_000)
    case 'day':
      return new Date(d.getTime() + n * DAY_MS)
    case 'week':
      return new Date(d.getTime() + n * 7 * DAY_MS)
    case 'month':
      return addMonths(d, n)
    case 'quarter':
      return addMonths(d, n * 3)
    case 'year':
      return addMonths(d, n * 12)
  }
}

function anchorFor(unit: TimeUnit, now: Date): Date {
  return unit === 'second' || unit === 'minute' || unit === 'hour' ? now : startOfUtcDay(now)
}

const RELATIVE_RE = /^(last|next)\s+(?:(\d+)\s+)?([a-z]+)$/i
const AGO_RE = /^(\d+)\s+([a-z]+)\s+(ago|later)$/i
const ISO_DATE_RE =
  /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i

function parseIsoUtc(raw: string): Date | null {
  if (!ISO_DATE_RE.test(raw)) return null
  let normalized = raw.replace(' ', 'T')
  // date-only and datetimes without offset are interpreted as UTC
  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) normalized += 'T00:00:00Z'
  else if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized)) normalized += 'Z'
  const d = new Date(normalized)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Parses one side of `<since> : <until>`. Returns `null` for an open (empty) side. */
export function parseTimeExpression(raw: string, now: Date, original: string = raw): Date | null {
  const s = raw.trim()
  if (s === '') return null
  const lower = s.toLowerCase()
  if (lower === 'now') return new Date(now.getTime())
  if (lower === 'today') return startOfUtcDay(now)
  const ago = AGO_RE.exec(s)
  if (ago) {
    const unit = parseUnit(ago[2] ?? '')
    if (!unit) throw new TimeRangeError(original)
    const n = Number(ago[1])
    return addUnits(anchorFor(unit, now), ago[3]?.toLowerCase() === 'ago' ? -n : n, unit)
  }
  const iso = parseIsoUtc(s)
  if (iso) return iso
  throw new TimeRangeError(original)
}

export function isNoFilter(expr: string | null | undefined): boolean {
  return expr == null || expr.trim() === '' || expr.trim().toLowerCase() === NO_FILTER.toLowerCase()
}

/**
 * Resolves a time range expression to a half-open interval `[since, until)`.
 * @throws TimeRangeError for invalid expressions
 */
export function parseTimeRange(expr: string | null | undefined, now: Date): TimeRangeBounds {
  if (isNoFilter(expr)) return { since: null, until: null }
  const s = (expr ?? '').trim()

  // the separator is a colon delimited by whitespace or the string boundaries (ISO times contain
  // colons too, but never surrounded by blanks)
  const rangeMatch = /(?:^|\s):(?:\s|$)/.exec(s)
  if (rangeMatch) {
    const idx = rangeMatch.index + rangeMatch[0].indexOf(':')
    const since = parseTimeExpression(s.slice(0, idx), now, s)
    const until = parseTimeExpression(s.slice(idx + 1), now, s)
    if (since && until && since.getTime() > until.getTime()) throw new TimeRangeError(s)
    return { since, until }
  }

  const rel = RELATIVE_RE.exec(s)
  if (rel) {
    const unit = parseUnit(rel[3] ?? '')
    if (!unit) throw new TimeRangeError(s)
    const n = rel[2] === undefined ? 1 : Number(rel[2])
    if (n <= 0) throw new TimeRangeError(s)
    const anchor = anchorFor(unit, now)
    return rel[1]?.toLowerCase() === 'last'
      ? { since: addUnits(anchor, -n, unit), until: anchor }
      : { since: anchor, until: addUnits(anchor, n, unit) }
  }

  // a single ISO timestamp without separator is not part of the grammar
  throw new TimeRangeError(s)
}

/** `true` if `expr` is valid according to the grammar. */
export function isValidTimeRange(
  expr: string | null | undefined,
  now: Date = new Date(0),
): boolean {
  try {
    parseTimeRange(expr, now)
    return true
  } catch {
    return false
  }
}

/** Formats a date as `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm:ss` (UTC) depending on its time part. */
export function formatUtc(d: Date): string {
  const iso = d.toISOString()
  return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso.slice(0, 19)
}
