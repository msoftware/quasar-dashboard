import { defineAsyncComponent } from 'vue'
import type { TableParams, VizPlugin } from '../../types/viz'
import { buildTableQuery, validateTable } from './buildQuery'
import { tableControlPanel, tableDefaults } from './controlPanel'

export const tablePlugin: VizPlugin<TableParams> = {
  type: 'table',
  labelKey: 'explore.viz.table.name',
  icon: 'table_chart',
  controlPanel: tableControlPanel,
  defaults: tableDefaults,
  validate: validateTable,
  buildQuery: buildTableQuery,
  // lazy: keeps the registry free of UI imports and splits the viz code
  component: defineAsyncComponent(() => import('./TableChart.vue')),
}

export { buildTableQuery, validateTable, tableDefaults }
export { transformTableProps } from './transformProps'
