import type { Database, Id } from '../../types/domain'
import type { ListQuery, ListResponse, SingleResponse } from '../../types/api'
import type { ApiClient } from '../http-client'

export function databasesApi(client: ApiClient) {
  return {
    list: (q: ListQuery = {}, signal?: AbortSignal) =>
      client.get<ListResponse<Database>>('/database/', q, signal),
    get: (id: Id, signal?: AbortSignal) =>
      client.get<SingleResponse<Database>>(`/database/${id}`, undefined, signal),
  }
}
export type DatabasesApi = ReturnType<typeof databasesApi>
