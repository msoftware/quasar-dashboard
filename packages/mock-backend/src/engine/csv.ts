import type { QueryResult, ResultValue } from '../contract'

const NEEDS_QUOTES = /[",\r\n]/

function cell(value: ResultValue, temporal: boolean): string {
  if (value === null) return ''
  const text = temporal && typeof value === 'number' ? new Date(value).toISOString() : String(value)
  return NEEDS_QUOTES.test(text) || text !== text.trim() ? `"${text.replace(/"/g, '""')}"` : text
}

/**
 * RFC-4180 CSV writer: comma separated, CRLF line endings, header row with `colnames`,
 * fields with commas/quotes/line breaks quoted, temporal values as ISO-8601.
 */
export function toCsv(result: QueryResult): string {
  const header = result.colnames.map((c) => cell(c, false)).join(',')
  const lines = result.data.map((row) =>
    result.colnames.map((c, i) => cell(row[c] ?? null, result.coltypes[i] === 2)).join(','),
  )
  return [header, ...lines].join('\r\n') + '\r\n'
}
