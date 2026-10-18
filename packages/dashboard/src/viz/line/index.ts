import { defineAsyncComponent } from 'vue'
import type { LineParams, VizPlugin } from '../../types/viz'
import { buildXYQuery, validateXY } from '../shared/xy'
import { lineControlPanel, lineDefaults } from './controlPanel'

export const linePlugin: VizPlugin<LineParams> = {
  type: 'line',
  labelKey: 'explore.viz.line.name',
  icon: 'show_chart',
  controlPanel: lineControlPanel,
  defaults: lineDefaults,
  validate: validateXY,
  buildQuery: buildXYQuery,
  component: defineAsyncComponent(() => import('./LineChart.vue')),
}

export { lineDefaults }
export { transformLineProps } from './transformProps'
