import { chartDataApi } from './endpoints/chartData'
import { chartsApi } from './endpoints/charts'
import { dashboardsApi } from './endpoints/dashboards'
import { databasesApi } from './endpoints/databases'
import { datasetsApi } from './endpoints/datasets'
import type { ApiClient } from './http-client'

/** Typed resource API on top of the `ApiClient`. */
export function createDashboardApi(client: ApiClient) {
  return {
    client,
    databases: databasesApi(client),
    datasets: datasetsApi(client),
    charts: chartsApi(client),
    dashboards: dashboardsApi(client),
    chartData: chartDataApi(client),
  }
}
export type DashboardApi = ReturnType<typeof createDashboardApi>

export { createApiClient, DEFAULT_API_PREFIX, DEFAULT_TIMEOUT_MS } from './http-client'
export type { ApiClient, ApiClientOptions } from './http-client'
export { ApiError, isApiError, isAbortError, toApiError, messageFromBody } from './errors'
export type { ApiErrorKind } from './errors'
export { encodeQuery, filenameFromContentDisposition, isListQuery } from './query-string'
export type { ColumnValuesOptions } from './endpoints/datasets'
