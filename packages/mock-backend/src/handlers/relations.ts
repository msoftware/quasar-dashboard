import type { Chart, Dashboard, GridLayoutItem, Id } from '../contract'
import type { MockDb } from '../db/schema'
import { DEFAULT_SIZES } from '../db/seed'

/** Chart ids referenced by the items of a dashboard (in item order, unique). */
export function dashboardChartIds(d: Dashboard): Id[] {
  const ids: Id[] = []
  for (const item of d.position_json.items) {
    if (item.type === 'chart' && !ids.includes(item.chartId)) ids.push(item.chartId)
  }
  return ids
}

/** Dashboard ids containing the chart. */
export function chartDashboardIds(db: MockDb, chartId: Id): Id[] {
  return [...db.dashboards.values()]
    .filter((d) => d.position_json.items.some((i) => i.type === 'chart' && i.chartId === chartId))
    .map((d) => d.id)
    .sort((a, b) => a - b)
}

/** Chart with derived `dashboards`. */
export function serializeChart(db: MockDb, chart: Chart): Chart {
  return { ...structuredClone(chart), dashboards: chartDashboardIds(db, chart.id) }
}

/** Dashboard with derived `charts`. */
export function serializeDashboard(d: Dashboard): Dashboard {
  return { ...structuredClone(d), charts: dashboardChartIds(d) }
}

function uniqueItemId(d: Dashboard, base: string): string {
  const existing = new Set(d.position_json.items.map((i) => i.id))
  if (!existing.has(base)) return base
  let n = 2
  while (existing.has(`${base}-${n}`)) n += 1
  return `${base}-${n}`
}

/** Appends a chart item at the bottom of the dashboard grid with its default size. */
export function appendChartItem(d: Dashboard, chart: Chart): void {
  if (d.position_json.items.some((i) => i.type === 'chart' && i.chartId === chart.id)) return
  const id = uniqueItemId(d, `chart-${chart.id}`)
  const size = chart.viz_type === 'big_number' ? DEFAULT_SIZES.big_number : DEFAULT_SIZES.chart
  const bottom = d.position_json.layout.reduce((max, l) => Math.max(max, l.y + l.h), 0)
  const layout: GridLayoutItem = { i: id, x: 0, y: bottom, w: size.w, h: size.h, minW: 2, minH: 2 }
  d.position_json.items.push({ id, type: 'chart', chartId: chart.id })
  d.position_json.layout.push(layout)
}

/** Removes every reference to a chart from a dashboard. */
export function removeChartFromDashboard(d: Dashboard, chartId: Id): boolean {
  const removed = new Set(
    d.position_json.items
      .filter((i) => i.type === 'chart' && i.chartId === chartId)
      .map((i) => i.id),
  )
  if (removed.size === 0) return false
  d.position_json.items = d.position_json.items.filter((i) => !removed.has(i.id))
  d.position_json.layout = d.position_json.layout.filter((l) => !removed.has(l.i))
  d.json_metadata.timed_refresh_immune_slices = d.json_metadata.timed_refresh_immune_slices.filter(
    (id) => id !== chartId,
  )
  for (const f of d.json_metadata.native_filter_configuration) {
    f.scope.excluded = f.scope.excluded.filter((id) => id !== chartId)
  }
  return true
}
