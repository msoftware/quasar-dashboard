import { defineAsyncComponent } from 'vue'
import type { ScatterParams, VizPlugin } from '../../types/viz'
import { buildScatterQuery, validateScatter } from './buildQuery'
import { scatterControlPanel, scatterDefaults } from './controlPanel'

export const scatterPlugin: VizPlugin<ScatterParams> = {
  type: 'scatter',
  labelKey: 'explore.viz.scatter.name',
  icon: 'scatter_plot',
  controlPanel: scatterControlPanel,
  defaults: scatterDefaults,
  validate: validateScatter,
  buildQuery: buildScatterQuery,
  component: defineAsyncComponent(() => import('./ScatterChart.vue')),
}

export { buildScatterQuery, validateScatter, scatterDefaults }
export { transformScatterProps } from './transformProps'
