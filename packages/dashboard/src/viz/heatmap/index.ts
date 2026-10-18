import { defineAsyncComponent } from 'vue'
import type { HeatmapParams, VizPlugin } from '../../types/viz'
import { buildHeatmapQuery, validateHeatmap } from './buildQuery'
import { heatmapControlPanel, heatmapDefaults } from './controlPanel'

export const heatmapPlugin: VizPlugin<HeatmapParams> = {
  type: 'heatmap',
  labelKey: 'explore.viz.heatmap.name',
  icon: 'grid_on',
  controlPanel: heatmapControlPanel,
  defaults: heatmapDefaults,
  validate: validateHeatmap,
  buildQuery: buildHeatmapQuery,
  component: defineAsyncComponent(() => import('./HeatmapChart.vue')),
}

export { buildHeatmapQuery, validateHeatmap, heatmapDefaults }
export { transformHeatmapProps } from './transformProps'
