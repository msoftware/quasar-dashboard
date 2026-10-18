import type { ChartDataResponse, QueryContext } from '../../types/query'
import type { ApiClient } from '../http-client'

export function chartDataApi(client: ApiClient) {
  return {
    /** `POST /chart/data` with `result_format: 'json'`. */
    query: (context: QueryContext, signal?: AbortSignal) =>
      client.post<ChartDataResponse>('/chart/data', { ...context, result_format: 'json' }, signal),
    /** `POST /chart/data` with `result_format: 'csv'` (first query only). */
    csv: (context: QueryContext, signal?: AbortSignal) =>
      client.postBlob(
        '/chart/data',
        { ...context, result_format: 'csv', result_type: 'full' },
        signal,
      ),
  }
}
export type ChartDataApi = ReturnType<typeof chartDataApi>
