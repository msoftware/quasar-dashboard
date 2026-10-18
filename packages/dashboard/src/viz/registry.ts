import { markRaw } from 'vue'
import type { ChartParams, VizPlugin, VizType } from '../types/viz'

const registry = new Map<VizType, VizPlugin>()

/**
 * Registers (or replaces) a visualization plugin.
 * @example registerVizType(myBarPlugin)
 */
export function registerVizType<P extends ChartParams>(plugin: VizPlugin<P>): void {
  registry.set(
    plugin.type,
    markRaw({ ...plugin, component: markRaw(plugin.component) }) as unknown as VizPlugin,
  )
}

/** Returns the plugin of a viz type, or `undefined` if none is registered. */
export function getVizPlugin(type: VizType | string | null | undefined): VizPlugin | undefined {
  return type ? registry.get(type as VizType) : undefined
}

/** All registered plugins in registration order. */
export function listVizPlugins(): VizPlugin[] {
  return [...registry.values()]
}
