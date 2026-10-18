import { defineComponent, h } from 'vue'
import type { AdhocMetric } from '../../src/types/query'
import { VIZ_TYPES, type ChartParams, type CommonParams, type VizPlugin } from '../../src/types/viz'
import { registerBuiltinVizTypes } from '../../src/viz/builtins'
import { getVizPlugin, registerVizType } from '../../src/viz/registry'
import { baseQuery } from '../../src/viz/shared/query'
import { commonDefaults } from '../../src/viz/shared/params'
import { validateMetrics } from '../../src/viz/shared/validate'

export const COUNT_STAR: AdhocMetric = {
  expressionType: 'SIMPLE',
  aggregate: 'COUNT',
  column: null,
  label: 'COUNT(*)',
  hasCustomLabel: false,
  optionName: 'metric_count',
}

/** Minimal stand-in plugin (COUNT(*) per group-by) for types without a real implementation. */
export function fakePlugin(type: VizPlugin['type']): VizPlugin {
  return {
    type,
    labelKey: `explore.viz.${type}.name`,
    icon: 'insert_chart',
    controlPanel: [
      {
        titleKey: 'explore.sections.query',
        tab: 'data',
        controls: [
          {
            name: 'metrics',
            type: 'metrics',
            labelKey: 'explore.controls.metrics',
            multiple: true,
            required: true,
          },
          {
            name: 'groupby',
            type: 'columns',
            labelKey: 'explore.controls.groupby',
            multiple: true,
          },
          {
            name: 'adhoc_filters',
            type: 'adhoc_filters',
            labelKey: 'explore.controls.adhoc_filters',
          },
        ],
      },
      {
        titleKey: 'explore.sections.appearance',
        tab: 'customize',
        controls: [
          { name: 'show_title', type: 'checkbox', labelKey: 'explore.controls.show_title' },
        ],
      },
    ],
    defaults: () => ({ ...commonDefaults(), metrics: [COUNT_STAR], groupby: [] }),
    validate: (p, ds) => validateMetrics('metrics', p.metrics as AdhocMetric[], ds),
    buildQuery: (p: ChartParams, extra) => [
      {
        columns: Array.isArray(p.groupby) ? (p.groupby as string[]) : [],
        metrics: Array.isArray(p.metrics) ? (p.metrics as AdhocMetric[]) : [COUNT_STAR],
        ...baseQuery(p as Partial<CommonParams>, extra),
        row_limit: 100,
      },
    ],
    component: defineComponent({ render: () => h('div') }),
  }
}

/** Registers the built-in plugins and stand-ins for every missing type. */
export function registerTestPlugins(): void {
  registerBuiltinVizTypes()
  for (const type of VIZ_TYPES) if (!getVizPlugin(type)) registerVizType(fakePlugin(type))
}
