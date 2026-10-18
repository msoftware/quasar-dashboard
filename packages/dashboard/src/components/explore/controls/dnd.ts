import type { DatasetColumn, DatasetMetric } from '../../../types/domain'

/** Drag & drop payloads from the dataset panel into controls. */
export const DND_COLUMN = 'application/x-qd-column'
export const DND_METRIC = 'application/x-qd-metric'

export function setColumnDrag(e: DragEvent, column: DatasetColumn): void {
  e.dataTransfer?.setData(DND_COLUMN, column.column_name)
  e.dataTransfer?.setData('text/plain', column.column_name)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
}

export function setMetricDrag(e: DragEvent, metric: DatasetMetric): void {
  e.dataTransfer?.setData(DND_METRIC, metric.metric_name)
  e.dataTransfer?.setData('text/plain', metric.metric_name)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
}

export function dragKind(e: DragEvent): 'column' | 'metric' | null {
  const types = e.dataTransfer?.types ?? []
  if (types.includes(DND_COLUMN)) return 'column'
  if (types.includes(DND_METRIC)) return 'metric'
  return null
}
