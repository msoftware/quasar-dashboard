import type { ChartParams, VizPlugin } from '../types/viz'
import { bigNumberPlugin } from './big_number'
import { registerVizType } from './registry'
import { tablePlugin } from './table'

/** The built-in visualization plugins in gallery order. */
export const BUILTIN_PLUGINS = [tablePlugin, bigNumberPlugin] as unknown as VizPlugin<ChartParams>[]

/** Registers the built-in viz types (idempotent). */
export function registerBuiltinVizTypes(): void {
  for (const plugin of BUILTIN_PLUGINS) registerVizType(plugin)
}
