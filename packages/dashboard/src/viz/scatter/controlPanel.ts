import { ROW_LIMIT_OPTIONS } from '../../types/query'
import type { ControlPanelSection, ScatterParams } from '../../types/viz'
import { appearanceSection, c, filtersSection, opt, timeSection } from '../shared/controls'
import { commonDefaults } from '../shared/params'

export const scatterControlPanel: ControlPanelSection[] = [
  {
    titleKey: 'explore.sections.query',
    tab: 'data',
    controls: [
      c('x_metric', 'metric', { required: true }),
      c('y_metric', 'metric', { required: true }),
      c('entity', 'column', { required: true, columnKind: 'groupby' }),
      c('size_metric', 'metric'),
      c('series', 'column', { columnKind: 'groupby', clearable: true }),
      c('row_limit', 'row_limit', { options: ROW_LIMIT_OPTIONS.map((v) => opt(v)) }),
    ],
  },
  timeSection(),
  filtersSection(),
  {
    titleKey: 'explore.sections.chart',
    tab: 'customize',
    controls: [
      c('log_x', 'checkbox'),
      c('log_y', 'checkbox'),
      c('min_symbol_size', 'number', { min: 2, max: 60, step: 1 }),
      c('max_symbol_size', 'number', { min: 2, max: 120, step: 1 }),
      c('x_axis_title', 'text'),
      c('y_axis_title', 'text'),
    ],
  },
  appearanceSection({ dateFormat: false }),
]

export function scatterDefaults(): Omit<ScatterParams, 'datasource' | 'viz_type'> {
  return {
    ...commonDefaults(),
    x_metric: null,
    y_metric: null,
    size_metric: null,
    entity: null,
    series: null,
    log_x: false,
    log_y: false,
    min_symbol_size: 8,
    max_symbol_size: 40,
    x_axis_title: '',
    y_axis_title: '',
  }
}
