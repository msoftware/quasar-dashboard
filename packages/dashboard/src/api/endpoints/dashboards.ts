import type { Chart, Dashboard, DashboardListItem, Id, NativeFilter } from '../../types/domain'
import type { DashboardCreate, ListQuery, ListResponse, SingleResponse } from '../../types/api'
import type { ApiClient } from '../http-client'

export function dashboardsApi(client: ApiClient) {
  return {
    list: (q: ListQuery = {}, signal?: AbortSignal) =>
      client.get<ListResponse<DashboardListItem>>('/dashboard/', q, signal),
    get: (idOrSlug: Id | string, signal?: AbortSignal) =>
      client.get<SingleResponse<Dashboard>>(
        `/dashboard/${encodeURIComponent(String(idOrSlug))}`,
        undefined,
        signal,
      ),
    /** Charts of a dashboard; like `GET /dashboard/{id_or_slug}` it accepts id or slug. */
    charts: (idOrSlug: Id | string, signal?: AbortSignal) =>
      client.get<{ result: Chart[] }>(
        `/dashboard/${encodeURIComponent(String(idOrSlug))}/charts`,
        undefined,
        signal,
      ),
    create: (body: DashboardCreate) => client.post<SingleResponse<Dashboard>>('/dashboard/', body),
    update: (id: Id, body: Partial<DashboardCreate>) =>
      client.put<SingleResponse<Dashboard>>(`/dashboard/${id}`, body),
    updateFilters: (id: Id, filters: NativeFilter[]) =>
      client.put<SingleResponse<Dashboard>>(`/dashboard/${id}/filters`, {
        native_filter_configuration: filters,
      }),
    remove: (id: Id) => client.delete<{ message: string }>(`/dashboard/${id}`),
  }
}
export type DashboardsApi = ReturnType<typeof dashboardsApi>
