import { toRaw } from 'vue'

/**
 * Deep copy of JSON data (params, layouts, filter values). Works for Vue reactive proxies, which
 * `structuredClone` rejects.
 */
export function clone<T>(value: T): T {
  if (value === undefined || value === null || typeof value !== 'object') return value
  return JSON.parse(JSON.stringify(toRaw(value))) as T
}
