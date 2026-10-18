import { delay, http, HttpResponse, type HttpHandler } from 'msw'
import type { ChartDataResponse, QueryContext } from './contract'

/**
 * Test overrides, used with `server.use(...)`, `worker.use(...)` or `network.use(...)`.
 * `path` is the request path including the API prefix, e.g. `/api/v1/chart/data`.
 */
export interface ScenarioOptions {
  /** HTTP method (default: all). */
  method?: 'get' | 'post' | 'put' | 'delete'
  /** Only the first matching request is affected (e.g. for retry tests). */
  once?: boolean
}

const pattern = (path: string) => `*${path}`

function handler(
  path: string,
  options: ScenarioOptions,
  resolver: Parameters<typeof http.all>[1],
): HttpHandler {
  const method = options.method ? http[options.method] : http.all
  return method(pattern(path), resolver, { once: options.once ?? false })
}

/** Responds with HTTP 500 and a Superset-like error body. */
export function serverError(path: string, options: ScenarioOptions = {}): HttpHandler {
  return handler(path, options, () =>
    HttpResponse.json(
      {
        message: 'Internal server error',
        errors: [
          { message: 'Internal server error', error_type: 'GENERIC_BACKEND_ERROR', level: 'error' },
        ],
      },
      { status: 500 },
    ),
  )
}

/** Delays matching requests by `ms`, then falls through to the regular handlers. */
export function slow(path: string, ms: number, options: ScenarioOptions = {}): HttpHandler {
  return handler(path, options, async () => {
    await delay(ms)
    return undefined
  })
}

/** Simulates a network error (`HttpResponse.error()`). */
export function networkError(path: string, options: ScenarioOptions = {}): HttpHandler {
  return handler(path, options, () => HttpResponse.error())
}

/** `/chart/data` returns an empty result (`rowcount: 0`) for every query. */
export function emptyResult(options: Omit<ScenarioOptions, 'method'> = {}): HttpHandler {
  return http.post(
    pattern('/api/v1/chart/data'),
    async ({ request }) => {
      const body = (await request.json()) as QueryContext
      const response: ChartDataResponse = {
        result: body.queries.map(() => ({
          colnames: [],
          coltypes: [],
          rowcount: 0,
          data: [],
          applied_filters: [],
          rejected_filters: [],
          from_dttm: null,
          to_dttm: null,
          query: 'SELECT 1 WHERE FALSE',
          is_cached: false,
          queried_dttm: '2026-06-30T00:00:00.000Z',
        })),
      }
      return HttpResponse.json(response)
    },
    { once: options.once ?? false },
  )
}

/** `/chart/data` responds with HTTP 422 (semantically invalid query). */
export function validationError(
  message = 'Unknown column "foo"',
  options: Omit<ScenarioOptions, 'method'> = {},
): HttpHandler {
  return http.post(
    pattern('/api/v1/chart/data'),
    () =>
      HttpResponse.json(
        { message, errors: [{ message, error_type: 'INVALID_COLUMN_ERROR', level: 'error' }] },
        { status: 422 },
      ),
    { once: options.once ?? false },
  )
}
