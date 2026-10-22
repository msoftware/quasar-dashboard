import type { ListQuery } from '../types/api'
import { ApiError, errorFromResponse, toApiError } from './errors'
import { encodeQuery, filenameFromContentDisposition, type QueryParams } from './query-string'

/** Low level JSON/REST client (fetch based, no auth, `credentials: 'omit'`). */
export interface ApiClient {
  get<T>(path: string, query?: ListQuery | QueryParams, signal?: AbortSignal): Promise<T>
  post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T>
  put<T>(path: string, body: unknown): Promise<T>
  delete<T>(path: string): Promise<T>
  postBlob(
    path: string,
    body: unknown,
    signal?: AbortSignal,
  ): Promise<{ blob: Blob; filename: string | null }>
}

export interface ApiClientOptions {
  baseUrl: string
  /** default `/api/v1` */
  apiPrefix?: string
  /**
   * Own `fetch` (auth with token renewal, tests). Resolved at request time, so request interception
   * installed later still applies.
   */
  fetch?: typeof fetch
  /** Static headers (no auth logic). */
  headers?: Record<string, string>
  /** default 30000 */
  requestTimeoutMs?: number
}

export const DEFAULT_API_PREFIX = '/api/v1'
export const DEFAULT_TIMEOUT_MS = 30_000

function combineSignals(signal: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

/** Creates the API client. */
export function createApiClient(options: ApiClientOptions): ApiClient {
  const base = `${options.baseUrl.replace(/\/+$/, '')}${options.apiPrefix ?? DEFAULT_API_PREFIX}`
  const timeoutMs = options.requestTimeoutMs ?? DEFAULT_TIMEOUT_MS
  const doFetch: typeof fetch = (input, init) => (options.fetch ?? globalThis.fetch)(input, init)

  async function send(
    method: string,
    path: string,
    init: {
      query?: ListQuery | QueryParams
      body?: unknown
      signal?: AbortSignal
      accept?: string
    },
  ): Promise<Response> {
    const url = `${base}${path}${encodeQuery(init.query)}`
    const headers: Record<string, string> = {
      Accept: init.accept ?? 'application/json',
      ...(init.body !== undefined && { 'Content-Type': 'application/json; charset=utf-8' }),
      ...options.headers,
    }
    let res: Response
    try {
      res = await doFetch(url, {
        method,
        headers,
        credentials: 'omit',
        signal: combineSignals(init.signal, timeoutMs),
        ...(init.body !== undefined && { body: JSON.stringify(init.body) }),
      })
    } catch (e) {
      throw toApiError(e, init.signal)
    }
    if (!res.ok) throw await errorFromResponse(res)
    return res
  }

  async function json<T>(res: Response, signal?: AbortSignal): Promise<T> {
    if (res.status === 204) return undefined as T
    try {
      const text = await res.text()
      return (text ? JSON.parse(text) : undefined) as T
    } catch (e) {
      if (e instanceof SyntaxError) throw new ApiError(res.status, null, 'Invalid JSON response')
      throw toApiError(e, signal)
    }
  }

  return {
    async get(path, query, signal) {
      const init = { ...(query && { query }), ...(signal && { signal }) }
      return json(await send('GET', path, init), signal)
    },
    async post(path, body, signal) {
      return json(await send('POST', path, { body, ...(signal && { signal }) }), signal)
    },
    async put(path, body) {
      return json(await send('PUT', path, { body }))
    },
    async delete(path) {
      return json(await send('DELETE', path, {}))
    },
    async postBlob(path, body, signal) {
      const res = await send('POST', path, {
        body,
        accept: 'text/csv, */*',
        ...(signal && { signal }),
      })
      try {
        const blob = await res.blob()
        return {
          blob,
          filename: filenameFromContentDisposition(res.headers.get('Content-Disposition')),
        }
      } catch (e) {
        throw toApiError(e, signal)
      }
    },
  }
}
