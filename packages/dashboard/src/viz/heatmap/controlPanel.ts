import { ROW_LIMIT_OPTIONS } from '../../types/query'
import type { ControlPanelSection, HeatmapParams } from '../../types/viz'
import {
  c,
  controlDescription,
  filtersSection,
  LEGEND_POSITIONS,
  opt,
  temporalColumnVisible,
  timeSection,
} from '../shared/controls'
import { commonDefaults } from '../shared/params'

export const heatmapControlPanel: ControlPanelSection[] = [
  {
    titleKey: 'explore.sections.query',
    tab: 'data',
    controls: [
      c('x_axis', 'column', { required: true, columnKind: 'groupby' }),
      c('y_axis', 'column', { required: true, columnKind: 'groupby' }),
      c('metric', 'metric', { required: true }),
      c('row_limit', 'row_limit', { options: ROW_LIMIT_OPTIONS.map((v) => opt(v)) }),
    ],
  },
  timeSection(temporalColumnVisible('x_axis', 'y_axis')),
  filtersSection(),
  {
    titleKey: 'explore.sections.chart',
    tab: 'customize',
    controls: [
      c('linear_color_scheme', 'color_scheme'),
      c('normalize_across', 'select', {
        descriptionKey: controlDescription('normalize_across'),
        options: [
          opt('heatmap', 'explore.options.normalizeHeatmap'),
          opt('x', 'explore.options.normalizeX'),
          opt('y', 'explore.options.normalizeY'),
        ],
      }),
      c('show_values', 'checkbox'),
    ],
  },
  {
    titleKey: 'explore.sections.appearance',
    tab: 'customize',
    controls: [
      c('show_title', 'checkbox'),
      c('number_format', 'number_format'),
      c('date_format', 'date_format'),
      c('show_legend', 'checkbox'),
      c('legend_position', 'select', {
        options: LEGEND_POSITIONS,
        visibleWhen: (p) => p.show_legend !== false,
      }),
    ],
  },
]

export function heatmapDefaults(): Omit<HeatmapParams, 'datasource' | 'viz_type'> {
  return {
    ...commonDefaults(),
    x_axis: null,
    y_axis: null,
    metric: null,
    linear_color_scheme: 'blues',
    normalize_across: 'heatmap',
    show_values: false,
    legend_position: 'bottom',
  }
}
