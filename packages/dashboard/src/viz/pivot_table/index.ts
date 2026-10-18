import { defineAsyncComponent } from 'vue'
import type { PivotParams, VizPlugin } from '../../types/viz'
import { buildPivotQuery, validatePivot } from './buildQuery'
import { pivotControlPanel, pivotDefaults } from './controlPanel'

export const pivotPlugin: VizPlugin<PivotParams> = {
  type: 'pivot_table',
  labelKey: 'explore.viz.pivot_table.name',
  icon: 'pivot_table_chart',
  controlPanel: pivotControlPanel,
  defaults: pivotDefaults,
  validate: validatePivot,
  buildQuery: buildPivotQuery,
  component: defineAsyncComponent(() => import('./PivotTable.vue')),
  // detail data (rows ∪ cols) is exported, not the totals
  csvQueryIndex: 0,
}

export { buildPivotQuery, validatePivot, pivotDefaults }
export { transformPivotProps } from './transformProps'
