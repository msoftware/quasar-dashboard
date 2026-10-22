import type { QueryResult, ResultValue } from '../contract'

const NEEDS_QUOTES = /[",\r\n]/
/** Spreadsheets run cells starting with these characters as formulas (CSV injection). */
const FORMULA_START = /^[=+\-@\t\r]/

function cell(value: ResultValue, temporal: boolean): string {
  if (value === null) return ''
  let text = temporal && typeof value === 'number' ? new Date(value).toISOString() : String(value)
  // text only: negative numbers stay numbers
  if (typeof value === 'string' && FORMULA_START.test(text)) text = `'${text}`
  return NEEDS_QUOTES.test(text) || text !== text.trim() ? `"${text.replace(/"/g, '""')}"` : text
}

/**
 * RFC-4180 CSV writer: comma separated, CRLF line endings, header row with `colnames`,
 * fields with commas/quotes/line breaks quoted, temporal values as ISO-8601. Text starting with
 * `=`, `+`, `-`, `@`, tab or CR gets a leading `'`, so spreadsheets do not run it as a formula.
 */
export function toCsv(result: QueryResult): string {
  const header = result.colnames.map((c) => cell(c, false)).join(',')
  const lines = result.data.map((row) =>
    result.colnames.map((c, i) => cell(row[c] ?? null, result.coltypes[i] === 2)).join(','),
  )
  return [header, ...lines].join('\r\n') + '\r\n'
}
