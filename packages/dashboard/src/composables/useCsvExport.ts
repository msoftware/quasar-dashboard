import { ref } from 'vue'
import type { QueryContext } from '../types/query'
import { csvFilename, triggerDownload, withBom } from '../utils/csv'
import { useDashboardApi } from './useDashboardApi'

/**
 * CSV export of the **current** query context (incl. native filters): `POST /chart/data` with
 * `result_format: 'csv'`, UTF-8 BOM prepended, file name `<slug>_<YYYYMMDD-HHmmss>.csv`.
 */
export function useCsvExport() {
  const api = useDashboardApi()
  const exporting = ref(false)

  async function exportCsv(
    context: QueryContext,
    sliceName: string,
    opts: { queryIndex?: number; now?: Date } = {},
  ): Promise<string> {
    exporting.value = true
    try {
      const index = opts.queryIndex ?? 0
      const query = context.queries[index] ?? context.queries[0]
      const { blob } = await api.chartData.csv({ ...context, queries: query ? [query] : [] })
      const filename = csvFilename(sliceName, opts.now ?? new Date())
      triggerDownload(await withBom(blob), filename)
      return filename
    } finally {
      exporting.value = false
    }
  }

  return { exporting, exportCsv }
}
