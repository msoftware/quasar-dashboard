import { http, HttpResponse } from 'msw'
import type { QueryContext } from '../contract'
import { executeQuery } from '../engine/aggregate'
import { toCsv } from '../engine/csv'
import { badRequest, guarded, notFound, readJson, url, type MockContext } from './util'

const RESULT_FORMATS = new Set(['json', 'csv'])
const RESULT_TYPES = new Set(['full', 'samples', 'query'])

/** Simulated result cache per handler set: identical queries without `force` are reported as cached. */
const caches = new WeakMap<MockContext, Set<string>>()

function validateContext(body: QueryContext): void {
  const errors: Record<string, string[]> = {}
  if (!body || typeof body !== 'object') throw badRequest('Request body must be a QueryContext')
  if (!body.datasource || typeof body.datasource.id !== 'number')
    errors.datasource = ['Missing datasource id.']
  if (!Array.isArray(body.queries) || body.queries.length === 0)
    errors.queries = ['At least one query required.']
  if (!RESULT_FORMATS.has(body.result_format)) errors.result_format = ['Must be "json" or "csv".']
  if (!RESULT_TYPES.has(body.result_type))
    errors.result_type = ['Must be "full", "samples" or "query".']
  if (Object.keys(errors).length > 0) throw badRequest(errors)
}

export function runQueryContext(ctx: MockContext, body: QueryContext, filename?: string): Response {
  validateContext(body)
  const ds = ctx.db.datasets.get(body.datasource.id)
  if (!ds) throw notFound('Dataset')
  const now = ctx.now()
  const cache = caches.get(ctx) ?? new Set<string>()
  caches.set(ctx, cache)
  const results = body.queries.map((q) => {
    const result = executeQuery(ds, ctx.db.rows(ds.id), q, now, { resultType: body.result_type })
    const key = JSON.stringify([ds.id, body.result_type, q])
    result.is_cached = !body.force && cache.has(key)
    cache.add(key)
    return result
  })
  if (body.result_format === 'csv') {
    // only the first query is exported
    return new HttpResponse(toCsv(results[0]!), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename ?? ds.table_name}.csv"`,
      },
    })
  }
  return HttpResponse.json({ result: results })
}

export const chartDataHandlers = (ctx: MockContext) => [
  http.post(
    url(ctx, '/chart/data'),
    guarded(ctx, async ({ request }) =>
      runQueryContext(ctx, await readJson<QueryContext>(request)),
    ),
  ),
]
