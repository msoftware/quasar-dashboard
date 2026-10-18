import type { Dataset, DatasetListItem, Id } from '../../types/domain'
import type { ColumnValuesResponse, ListQuery, ListResponse, SingleResponse } from '../../types/api'
import type { QueryFilter } from '../../types/query'
import type { ApiClient } from '../http-client'

export interface ColumnValuesOptions {
  search?: string
  limit?: number
  /** Restricts the values (cascading filters). */
  filters?: QueryFilter[]
}

export function datasetsApi(client: ApiClient) {
  return {
    list: (q: ListQuery = {}, signal?: AbortSignal) =>
      client.get<ListResponse<DatasetListItem>>('/dataset/', q, signal),
    get: (id: Id, signal?: AbortSignal) =>
      client.get<SingleResponse<Dataset>>(`/dataset/${id}`, undefined, signal),
    columnValues: (id: Id, column: string, opts: ColumnValuesOptions = {}, signal?: AbortSignal) =>
      client.get<ColumnValuesResponse>(
        `/dataset/${id}/column/${encodeURIComponent(column)}/values`,
        {
          search: opts.search,
          limit: opts.limit,
          filters:
            opts.filters && opts.filters.length > 0 ? JSON.stringify(opts.filters) : undefined,
        },
        signal,
      ),
  }
}
export type DatasetsApi = ReturnType<typeof datasetsApi>
