import type { BigNumberParams, ChartParams, ControlPanelSection } from '../../types/viz'
import { c, controlDescription, filtersSection } from '../shared/controls'
import { commonDefaults } from '../shared/params'

const trend = (p: ChartParams) => p.show_trend !== false

export const bigNumberControlPanel: ControlPanelSection[] = [
  {
    titleKey: 'explore.sections.query',
    tab: 'data',
    controls: [c('metric', 'metric', { required: true }), c('show_trend', 'checkbox')],
  },
  {
    titleKey: 'explore.sections.time',
    tab: 'data',
    controls: [
      c('granularity_sqla', 'granularity', {
        columnKind: 'temporal',
        required: true,
        visibleWhen: trend,
      }),
      c('time_grain_sqla', 'time_grain', { required: true, visibleWhen: trend }),
      c('time_range', 'time_range'),
      c('compare_lag', 'number', {
        min: 1,
        max: 365,
        step: 1,
        visibleWhen: trend,
        descriptionKey: controlDescription('compare_lag'),
      }),
    ],
  },
  filtersSection(),
  {
    titleKey: 'explore.sections.chart',
    tab: 'customize',
    controls: [
      c('subheader', 'text'),
      c('show_sparkline', 'checkbox', { visibleWhen: trend }),
      c('increase_is_good', 'checkbox', { visibleWhen: trend }),
    ],
  },
  {
    titleKey: 'explore.sections.appearance',
    tab: 'customize',
    controls: [
      c('show_title', 'checkbox'),
      c('number_format', 'number_format'),
      c('color_scheme', 'color_scheme'),
    ],
  },
]

export function bigNumberDefaults(): Omit<BigNumberParams, 'datasource' | 'viz_type'> {
  return {
    ...commonDefaults(),
    show_legend: false,
    time_grain_sqla: 'P1D',
    metric: null,
    show_trend: true,
    compare_lag: 1,
    subheader: '',
    show_sparkline: true,
    increase_is_good: true,
  }
}
