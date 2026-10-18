import { defineAsyncComponent } from 'vue'
import type { BigNumberParams, VizPlugin } from '../../types/viz'
import { buildBigNumberQuery, validateBigNumber } from './buildQuery'
import { bigNumberControlPanel, bigNumberDefaults } from './controlPanel'

export const bigNumberPlugin: VizPlugin<BigNumberParams> = {
  type: 'big_number',
  labelKey: 'explore.viz.big_number.name',
  icon: 'pin',
  controlPanel: bigNumberControlPanel,
  defaults: bigNumberDefaults,
  validate: validateBigNumber,
  buildQuery: buildBigNumberQuery,
  // lazy: keeps the registry free of UI imports and splits the viz code
  component: defineAsyncComponent(() => import('./BigNumberChart.vue')),
}

export { buildBigNumberQuery, validateBigNumber, bigNumberDefaults }
export { transformBigNumberProps } from './transformProps'
