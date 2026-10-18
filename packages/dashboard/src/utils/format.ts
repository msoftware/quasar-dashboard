import type { TimeGrain } from '../types/query'

/** Number formats offered in the UI (d3-like subset). */
export const NUMBER_FORMATS = [
  'SMART_NUMBER',
  ',d',
  ',.2f',
  '.1%',
  '.2%',
  '€,.2f',
  '€,.0f',
  '$,.2f',
] as const
export const DATE_FORMATS = [
  'smart_date',
  '%Y-%m-%d',
  '%d.%m.%Y',
  '%Y-%m-%d %H:%M:%S',
  '%d.%m.%Y %H:%M',
  '%b %Y',
  '%Y',
] as const

const SPEC_RE = /^([€$£])?(,)?(?:\.(\d+))?([dfs%])$/

const cache = new Map<string, Intl.NumberFormat>()
function nf(locale: string, opts: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(opts)}`
  let f = cache.get(key)
  if (!f) {
    f = new Intl.NumberFormat(locale, opts)
    cache.set(key, f)
  }
  return f
}

const CURRENCY: Record<string, string> = { '€': 'EUR', $: 'USD', '£': 'GBP' }

/**
 * Formats a number with a d3-like format spec using `Intl.NumberFormat`:
 * `SMART_NUMBER` (compact), `,d`, `,.2f`, `.1%`, `€,.2f` … Unknown specs fall back to `SMART_NUMBER`.
 */
export function formatNumber(
  value: number | null | undefined,
  spec: string | null | undefined,
  locale = 'en',
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–'
  const s = spec ?? 'SMART_NUMBER'
  const m = SPEC_RE.exec(s)
  if (!m) {
    const abs = Math.abs(value)
    if (abs !== 0 && abs < 1) return nf(locale, { maximumSignificantDigits: 3 }).format(value)
    return nf(locale, { notation: 'compact', maximumFractionDigits: abs >= 1000 ? 1 : 2 }).format(
      value,
    )
  }
  const [, symbol, group, precisionRaw, type] = m
  const precision = precisionRaw === undefined ? undefined : Number(precisionRaw)
  const opts: Intl.NumberFormatOptions = { useGrouping: Boolean(group) }
  if (symbol) {
    opts.style = 'currency'
    opts.currency = CURRENCY[symbol] ?? 'EUR'
  }
  switch (type) {
    case 'd':
      opts.maximumFractionDigits = 0
      opts.minimumFractionDigits = 0
      return nf(locale, opts).format(Math.round(value))
    case '%':
      opts.style = 'percent'
      opts.minimumFractionDigits = precision ?? 0
      opts.maximumFractionDigits = precision ?? 0
      return nf(locale, opts).format(value)
    case 's':
      return nf(locale, { notation: 'compact', maximumSignificantDigits: precision ?? 3 }).format(
        value,
      )
    default:
      opts.minimumFractionDigits = precision ?? 2
      opts.maximumFractionDigits = precision ?? 2
      return nf(locale, opts).format(value)
  }
}

const pad = (n: number, len = 2) => String(n).padStart(len, '0')

/** Month names via Intl (cached per locale). */
function monthName(month: number, locale: string, style: 'short' | 'long'): string {
  return new Intl.DateTimeFormat(locale, { month: style, timeZone: 'UTC' }).format(
    Date.UTC(2000, month, 1),
  )
}

/**
 * Formats an epoch-ms timestamp (UTC) with a strftime-like pattern (`%Y %m %d %H %M %S %b %B`)
 * or `smart_date` (date only if the time is midnight).
 */
export function formatDate(
  value: number | string | null | undefined,
  spec: string | null | undefined,
  locale = 'en',
): string {
  if (value === null || value === undefined || value === '') return '–'
  const ms = typeof value === 'number' ? value : Date.parse(value)
  if (Number.isNaN(ms)) return String(value)
  const d = new Date(ms)
  const pattern =
    !spec || spec === 'smart_date'
      ? d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0
        ? '%Y-%m-%d'
        : '%Y-%m-%d %H:%M'
      : spec
  return pattern.replace(/%([YmdHMSbBy%])/g, (_, token: string) => {
    switch (token) {
      case 'Y':
        return String(d.getUTCFullYear())
      case 'y':
        return pad(d.getUTCFullYear() % 100)
      case 'm':
        return pad(d.getUTCMonth() + 1)
      case 'd':
        return pad(d.getUTCDate())
      case 'H':
        return pad(d.getUTCHours())
      case 'M':
        return pad(d.getUTCMinutes())
      case 'S':
        return pad(d.getUTCSeconds())
      case 'b':
        return monthName(d.getUTCMonth(), locale, 'short')
      case 'B':
        return monthName(d.getUTCMonth(), locale, 'long')
      default:
        return '%'
    }
  })
}

/** Suitable date pattern for axis labels of a time grain. */
export function dateFormatForGrain(grain: TimeGrain | null | undefined): string {
  switch (grain) {
    case 'P1Y':
      return '%Y'
    case 'P1M':
    case 'P3M':
      return '%b %Y'
    case 'P1D':
    case 'P1W':
      return '%Y-%m-%d'
    case null:
    case undefined:
      return 'smart_date'
    default:
      return '%Y-%m-%d %H:%M'
  }
}

/** Formats any result value for display (tables, tooltips). */
export function formatValue(
  value: string | number | boolean | null | undefined,
  coltype: number | undefined,
  opts: { numberFormat?: string | null; dateFormat?: string | null; locale?: string } = {},
): string {
  if (value === null || value === undefined) return '–'
  if (coltype === 2 && (typeof value === 'number' || typeof value === 'string')) {
    return formatDate(value, opts.dateFormat ?? 'smart_date', opts.locale)
  }
  if (typeof value === 'number')
    return formatNumber(value, opts.numberFormat ?? 'SMART_NUMBER', opts.locale)
  return String(value)
}
