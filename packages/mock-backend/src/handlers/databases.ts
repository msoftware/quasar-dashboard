import { http, HttpResponse } from 'msw'
import type { Database } from '../contract'
import {
  applyListQuery,
  guarded,
  notFound,
  parseId,
  parseListQuery,
  url,
  type MockContext,
} from './util'

export const databaseHandlers = (ctx: MockContext) => [
  http.get(
    url(ctx, '/database/'),
    guarded(ctx, ({ request }) => {
      const q = parseListQuery(request.url)
      const list = applyListQuery<Database>(
        [...ctx.db.databases.values()],
        q,
        { database_name: (d) => d.database_name, backend: (d) => d.backend, id: (d) => d.id },
        { database_name: (d) => d.database_name, id: (d) => d.id },
        { column: 'database_name', direction: 'asc' },
      )
      return HttpResponse.json(structuredClone(list))
    }),
  ),
  http.get(
    url(ctx, '/database/:id'),
    guarded(ctx, ({ params }) => {
      const id = parseId(params.id, 'Database')
      const db = ctx.db.databases.get(id)
      if (!db) throw notFound('Database')
      return HttpResponse.json({ id, result: structuredClone(db) })
    }),
  ),
]
