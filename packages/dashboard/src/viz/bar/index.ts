import { defineAsyncComponent } from 'vue'
import type { BarParams, VizPlugin } from '../../types/viz'
import { buildXYQuery, validateXY } from '../shared/xy'
import { barControlPanel, barDefaults } from './controlPanel'

export const barPlugin: VizPlugin<BarParams> = {
  type: 'bar',
  labelKey: 'explore.viz.bar.name',
  icon: 'bar_chart',
  controlPanel: barControlPanel,
  defaults: barDefaults,
  validate: validateXY,
  buildQuery: buildXYQuery,
  component: defineAsyncComponent(() => import('./BarChart.vue')),
}

export { barDefaults }
export { transformBarProps } from './transformProps'
