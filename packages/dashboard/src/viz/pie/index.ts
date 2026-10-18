import { defineAsyncComponent } from 'vue'
import type { PieParams, VizPlugin } from '../../types/viz'
import { buildPieQuery, validatePie } from './buildQuery'
import { pieControlPanel, pieDefaults } from './controlPanel'

export const piePlugin: VizPlugin<PieParams> = {
  type: 'pie',
  labelKey: 'explore.viz.pie.name',
  icon: 'pie_chart',
  controlPanel: pieControlPanel,
  defaults: pieDefaults,
  validate: validatePie,
  buildQuery: buildPieQuery,
  component: defineAsyncComponent(() => import('./PieChart.vue')),
}

export { buildPieQuery, validatePie, pieDefaults }
export { transformPieProps } from './transformProps'
