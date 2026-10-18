import type { ChartParams, VizPlugin } from '../types/viz'
import { barPlugin } from './bar'
import { bigNumberPlugin } from './big_number'
import { heatmapPlugin } from './heatmap'
import { linePlugin } from './line'
import { piePlugin } from './pie'
import { pivotPlugin } from './pivot_table'
import { registerVizType } from './registry'
import { scatterPlugin } from './scatter'
import { tablePlugin } from './table'

/** The built-in visualization plugins in gallery order. */
export const BUILTIN_PLUGINS = [
  tablePlugin,
  bigNumberPlugin,
  barPlugin,
  linePlugin,
  piePlugin,
  scatterPlugin,
  heatmapPlugin,
  pivotPlugin,
] as unknown as VizPlugin<ChartParams>[]

/** Registers the built-in viz types (idempotent). */
export function registerBuiltinVizTypes(): void {
  for (const plugin of BUILTIN_PLUGINS) registerVizType(plugin)
}
