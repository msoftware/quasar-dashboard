import type { ListQuery } from '../types/api'

const LIST_QUERY_KEYS = new Set(['filters', 'order_column', 'order_direction', 'page', 'page_size'])

export type QueryParams = Record<string, string | number | boolean | null | undefined>

/** `true` if the object only contains `ListQuery` keys (it is then sent as `q`). */
export function isListQuery(query: ListQuery | QueryParams): query is ListQuery {
  const keys = Object.keys(query)
  return keys.length > 0 && keys.every((k) => LIST_QUERY_KEYS.has(k))
}

/**
 * Encodes a list query as URL encoded JSON in `q` (this API never uses Rison);
 * plain records become individual parameters. Returns `''` or a string starting with `?`.
 */
export function encodeQuery(query?: ListQuery | QueryParams): string {
  if (!query) return ''
  if (isListQuery(query)) return `?q=${encodeURIComponent(JSON.stringify(query))}`
  const parts: string[] = []
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  }
  return parts.length ? `?${parts.join('&')}` : ''
}

/** Extracts the file name of a `Content-Disposition` header (RFC 6266, incl. `filename*`). */
export function filenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null
  const star = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header)
  if (star?.[1]) {
    try {
      return decodeURIComponent(star[1].trim())
    } catch {
      return star[1].trim()
    }
  }
  const plain = /filename\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;]+))/.exec(header)
  const name = plain?.[1] ?? plain?.[2]
  return name ? name.trim().replace(/\\(.)/g, '$1') : null
}
