import { defineComponent, h, type Component } from 'vue'
import { Dark } from 'quasar'
import { createDb, executeQuery, seedTables } from '@jentsch/mock-backend'
import type { ChartParams, Dataset, QueryResult } from '../../src/types'
import { registerBuiltinVizTypes } from '../../src/viz/builtins'
import { getVizPlugin } from '../../src/viz/registry'

const fixtureDb = createDb()
export const seed = seedTables()
export const datasetById = (id: number) => seed.datasets.find((d) => d.id === id) as Dataset
export const chartParams = (id: number) =>
  structuredClone(seed.charts.find((c) => c.id === id)!.params)

/** Results of a chart config computed with the mock engine (deterministic fixture data). */
export function fixtureResults(params: ChartParams): QueryResult[] {
  registerBuiltinVizTypes()
  const plugin = getVizPlugin(params.viz_type)
  if (!plugin) throw new Error(`No plugin for ${params.viz_type}`)
  const datasetId = Number(String(params.datasource).split('__')[0])
  const ds = datasetById(datasetId)
  return plugin
    .buildQuery(params, { filters: [] })
    .map((q) => executeQuery(ds, fixtureDb.rows(ds.id), q, fixtureDb.now()))
}

/** Wraps a component in a fixed-size, padded box (stable screenshots). */
export function sized(component: Component, width = 640, height = 400): Component {
  return defineComponent({
    inheritAttrs: false,
    setup(_, { attrs }) {
      return () =>
        h(
          'div',
          {
            class: 'qd-test-frame',
            'data-testid': 'qd-test-frame',
            style: {
              width: `${width}px`,
              height: `${height}px`,
              padding: '12px',
              boxSizing: 'border-box',
            },
          },
          [h(component, attrs)],
        )
    },
  })
}

export function setDark(value: boolean): void {
  Dark.set(value)
}

/** Resolves when ECharts finished (no animation in test mode) and fonts are ready. */
export async function settle(ms = 300): Promise<void> {
  await document.fonts.ready
  await new Promise((r) => setTimeout(r, ms))
}

/** Text content of a locator, whitespace normalized (regex `toHaveTextContent` is unreliable here). */
export function textOf(locator: { element(): Element }): string {
  try {
    return (locator.element().textContent ?? '').replace(/\s+/g, ' ').trim()
  } catch {
    return ''
  }
}
