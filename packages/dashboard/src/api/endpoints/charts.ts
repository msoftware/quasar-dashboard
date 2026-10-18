import type { Chart, Id } from '../../types/domain'
import type { ChartCreate, ListQuery, ListResponse, SingleResponse } from '../../types/api'
import type { ChartDataResponse } from '../../types/query'
import type { ApiClient } from '../http-client'

export function chartsApi(client: ApiClient) {
  return {
    list: (q: ListQuery = {}, signal?: AbortSignal) =>
      client.get<ListResponse<Chart>>('/chart/', q, signal),
    get: (id: Id, signal?: AbortSignal) =>
      client.get<SingleResponse<Chart>>(`/chart/${id}`, undefined, signal),
    create: (body: ChartCreate) => client.post<SingleResponse<Chart>>('/chart/', body),
    update: (id: Id, body: Partial<ChartCreate>) =>
      client.put<SingleResponse<Chart>>(`/chart/${id}`, body),
    remove: (id: Id) => client.delete<{ message: string }>(`/chart/${id}`),
    /** Data of a saved chart (uses its stored query context). */
    data: (id: Id, signal?: AbortSignal) =>
      client.get<ChartDataResponse>(`/chart/${id}/data`, { format: 'json' }, signal),
  }
}
export type ChartsApi = ReturnType<typeof chartsApi>
