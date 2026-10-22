import {
  delay,
  HttpResponse,
  type DefaultBodyType,
  type HttpResponseResolver,
  type PathParams,
} from 'msw'
import type { ApiErrorBody, Id, ListFilter, ListQuery } from '../contract'
import type { MockDb } from '../db/schema'
import { QueryValidationError } from '../engine/errors'

export interface MockContext {
  /** Origin pattern, `*` matches every origin. */
  base: string
  apiPrefix: string
  latencyMs: number
  db: MockDb
  now: () => Date
}

export const DEFAULT_PAGE_SIZE = 25
export const MAX_PAGE_SIZE = 100

/** Thrown inside handlers, converted to an error response. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: ApiErrorBody,
  ) {
    super(typeof body.message === 'string' ? body.message : 'Validation error')
  }
}

export const badRequest = (message: ApiErrorBody['message']) => new HttpError(400, { message })
export const notFound = (what: string) => new HttpError(404, { message: `${what} not found` })

/**
 * Optimistic locking: a `version` in a `PUT` body must equal the stored one, otherwise someone else
 * changed the resource in between (409). Without `version` the write is not checked.
 */
export function checkVersion(expected: unknown, current: number, what: string): void {
  if (expected === undefined || expected === null) return
  if (typeof expected !== 'number' || !Number.isInteger(expected))
    throw badRequest({ version: ['Must be an integer.'] })
  if (expected !== current)
    throw new HttpError(409, {
      message: { version: [`${what} was changed by someone else. Reload and try again.`] },
    })
}

/** File name for `Content-Disposition`: without control characters, quotes and backslashes. */
export function safeFilename(name: string): string {
  // eslint-disable-next-line no-control-regex
  return name.replace(/[\u0000-\u001f\u007f"\\]/g, '')
}

export function url(ctx: MockContext, path: string): string {
  return `${ctx.base}${ctx.apiPrefix}${path}`
}

export async function latency(ctx: MockContext): Promise<void> {
  if (ctx.latencyMs > 0) await delay(ctx.latencyMs)
}

export function toErrorResponse(e: unknown): Response {
  if (e instanceof HttpError) return HttpResponse.json(e.body, { status: e.status })
  if (e instanceof QueryValidationError) {
    const body: ApiErrorBody = {
      message: e.message,
      errors: [{ message: e.message, error_type: e.errorType, level: 'error', extra: e.extra }],
    }
    return HttpResponse.json(body, { status: 422 })
  }
  const message = e instanceof Error ? e.message : 'Internal server error'
  return HttpResponse.json(
    { message, errors: [{ message, error_type: 'GENERIC_BACKEND_ERROR', level: 'error' }] },
    { status: 500 },
  )
}

type Resolver = HttpResponseResolver<PathParams, DefaultBodyType>
export type ResolverInfo = Parameters<Resolver>[0]

/** Wraps a resolver: latency + error conversion. */
export function guarded(
  ctx: MockContext,
  fn: (info: ResolverInfo) => Response | Promise<Response>,
): Resolver {
  return async (info) => {
    await latency(ctx)
    try {
      return await fn(info)
    } catch (e) {
      return toErrorResponse(e)
    }
  }
}

export function parseId(raw: string | readonly string[] | undefined, what: string): Id {
  const value = Array.isArray(raw) ? raw[0] : raw
  const id = Number(value)
  if (!Number.isInteger(id) || id <= 0) throw notFound(what)
  return id
}

export async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T
  } catch {
    throw badRequest('Request body must be valid JSON')
  }
}

const OPERATORS = new Set(['eq', 'neq', 'ct', 'sw', 'gt', 'lt', 'in'])

/** Parses the URL encoded JSON `q` parameter (Superset `get_list_schema`). */
export function parseListQuery(
  requestUrl: string,
): Required<Pick<ListQuery, 'page' | 'page_size'>> & ListQuery {
  const raw = new URL(requestUrl).searchParams.get('q')
  let q: ListQuery = {}
  if (raw) {
    try {
      q = JSON.parse(raw) as ListQuery
    } catch {
      throw badRequest('Invalid "q" parameter: not valid JSON')
    }
    if (typeof q !== 'object' || q === null || Array.isArray(q))
      throw badRequest('Invalid "q" parameter')
  }
  const page = q.page ?? 0
  const pageSize = q.page_size ?? DEFAULT_PAGE_SIZE
  if (!Number.isInteger(page) || page < 0) throw badRequest({ page: ['Must be an integer >= 0'] })
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    throw badRequest({ page_size: [`Must be between 1 and ${MAX_PAGE_SIZE}`] })
  }
  if (q.order_direction && q.order_direction !== 'asc' && q.order_direction !== 'desc') {
    throw badRequest({ order_direction: ['Must be "asc" or "desc"'] })
  }
  for (const f of q.filters ?? []) {
    if (!f || typeof f.col !== 'string' || !OPERATORS.has(f.opr))
      throw badRequest({ filters: ['Invalid filter'] })
  }
  return { ...q, page, page_size: pageSize }
}

type Accessor<T> = (item: T) => string | number | boolean | null

function matches(value: string | number | boolean | null, f: ListFilter): boolean {
  const v = f.value
  switch (f.opr) {
    case 'eq':
      return value === v || (value !== null && String(value) === String(v))
    case 'neq':
      return !(value === v || (value !== null && String(value) === String(v)))
    case 'ct':
      return value !== null && String(value).toLowerCase().includes(String(v).toLowerCase())
    case 'sw':
      return value !== null && String(value).toLowerCase().startsWith(String(v).toLowerCase())
    case 'gt':
      return (
        value !== null &&
        (typeof value === 'number' ? value > Number(v) : String(value) > String(v))
      )
    case 'lt':
      return (
        value !== null &&
        (typeof value === 'number' ? value < Number(v) : String(value) < String(v))
      )
    case 'in':
      return Array.isArray(v) && v.some((x) => String(x) === String(value))
  }
}

/** Filters, sorts and paginates a resource list according to `q`. */
export function applyListQuery<T extends { id: Id }>(
  items: T[],
  q: ReturnType<typeof parseListQuery>,
  filterable: Record<string, Accessor<T>>,
  sortable: Record<string, Accessor<T>>,
  defaultOrder: { column: string; direction: 'asc' | 'desc' },
): { count: number; ids: Id[]; result: T[] } {
  let list = items
  for (const f of q.filters ?? []) {
    const get = filterable[f.col]
    if (!get) throw badRequest({ filters: [`Column "${f.col}" is not filterable`] })
    list = list.filter((item) => matches(get(item), f))
  }
  const orderColumn = q.order_column ?? defaultOrder.column
  const getSort = sortable[orderColumn]
  if (!getSort) throw badRequest({ order_column: [`Column "${orderColumn}" is not sortable`] })
  const dir =
    (q.order_direction ?? (q.order_column ? 'asc' : defaultOrder.direction)) === 'asc' ? 1 : -1
  list = list.slice().sort((a, b) => {
    const va = getSort(a)
    const vb = getSort(b)
    if (va === vb) return a.id - b.id
    if (va === null) return 1
    if (vb === null) return -1
    const c =
      typeof va === 'number' && typeof vb === 'number'
        ? va - vb
        : String(va).localeCompare(String(vb), 'en', { sensitivity: 'base' })
    return c === 0 ? a.id - b.id : c * dir
  })
  const start = q.page * q.page_size
  const page = list.slice(start, start + q.page_size)
  return { count: list.length, ids: page.map((i) => i.id), result: page }
}
