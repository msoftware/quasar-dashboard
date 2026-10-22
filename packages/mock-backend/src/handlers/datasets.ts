import { http, HttpResponse } from 'msw'
import type { Dataset, DatasetListItem, QueryFilter } from '../contract'
import { executeQuery } from '../engine/aggregate'
import {
  applyListQuery,
  badRequest,
  guarded,
  notFound,
  parseId,
  parseListQuery,
  url,
  type MockContext,
} from './util'

function toListItem(d: Dataset): DatasetListItem {
  const { columns, metrics: _metrics, ...rest } = d
  return { ...structuredClone(rest), column_count: columns.length }
}

export const datasetHandlers = (ctx: MockContext) => [
  http.get(
    url(ctx, '/dataset/'),
    guarded(ctx, ({ request }) => {
      const q = parseListQuery(request.url)
      const list = applyListQuery<Dataset>(
        [...ctx.db.datasets.values()],
        q,
        {
          table_name: (d) => d.table_name,
          schema: (d) => d.schema,
          database: (d) => d.database.id,
          id: (d) => d.id,
        },
        {
          table_name: (d) => d.table_name,
          schema: (d) => d.schema,
          database: (d) => d.database.database_name,
          changed_on: (d) => d.changed_on,
          column_count: (d) => d.columns.length,
          id: (d) => d.id,
        },
        { column: 'table_name', direction: 'asc' },
      )
      return HttpResponse.json({ ...list, result: list.result.map(toListItem) })
    }),
  ),

  http.get(
    url(ctx, '/dataset/:id'),
    guarded(ctx, ({ params }) => {
      const id = parseId(params.id, 'Dataset')
      const ds = ctx.db.datasets.get(id)
      if (!ds) throw notFound('Dataset')
      return HttpResponse.json({ id, result: structuredClone(ds) })
    }),
  ),

  /**
   * Distinct values for filter UIs. Extension: optional `filters` (URL encoded JSON `QueryFilter[]`)
   * restricts the values, e.g. for cascading native filters.
   */
  http.get(
    url(ctx, '/dataset/:id/column/:column/values'),
    guarded(ctx, ({ params, request }) => {
      const id = parseId(params.id, 'Dataset')
      const ds = ctx.db.datasets.get(id)
      if (!ds) throw notFound('Dataset')
      const columnName = decodeURIComponent(String(params.column))
      if (!ds.columns.some((c) => c.column_name === columnName)) throw notFound('Column')
      const sp = new URL(request.url).searchParams
      const search = (sp.get('search') ?? '').trim().toLowerCase()
      const limitRaw = sp.get('limit')
      const limit = limitRaw === null ? 1000 : Number(limitRaw)
      if (!Number.isInteger(limit) || limit < 1 || limit > 10000)
        throw badRequest({ limit: ['Must be 1..10000'] })
      let filters: QueryFilter[] = []
      const filtersRaw = sp.get('filters')
      if (filtersRaw) {
        try {
          filters = JSON.parse(filtersRaw) as QueryFilter[]
        } catch {
          throw badRequest({ filters: ['Must be URL encoded JSON'] })
        }
        if (!Array.isArray(filters)) throw badRequest({ filters: ['Must be an array'] })
      }
      const res = executeQuery(
        ds,
        ctx.db.rows(id),
        {
          columns: [columnName],
          metrics: [],
          filters,
          orderby: [[columnName, true]],
          row_limit: null,
        },
        ctx.now(),
        { unlimited: true },
      )
      const values = res.data
        .map((r) => r[columnName] ?? null)
        .filter((v) => v !== null)
        .filter((v) => !search || String(v).toLowerCase().includes(search))
      return HttpResponse.json({ result: values.slice(0, limit), count: values.length })
    }),
  ),
]
