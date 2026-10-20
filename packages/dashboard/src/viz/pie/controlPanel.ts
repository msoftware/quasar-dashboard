import { ROW_LIMIT_OPTIONS } from '../../types/query'
import type { ControlPanelSection, PieParams } from '../../types/viz'
import {
  appearanceSection,
  c,
  controlDescription,
  filtersSection,
  opt,
  temporalColumnVisible,
  timeSection,
} from '../shared/controls'
import { commonDefaults } from '../shared/params'

export const pieControlPanel: ControlPanelSection[] = [
  {
    titleKey: 'explore.sections.query',
    tab: 'data',
    controls: [
      c('groupby', 'column', { required: true, columnKind: 'groupby' }),
      c('metric', 'metric', { required: true }),
      c('sort_desc', 'checkbox'),
      c('row_limit', 'row_limit', { options: [25, ...ROW_LIMIT_OPTIONS].map((v) => opt(v)) }),
    ],
  },
  timeSection(temporalColumnVisible('groupby')),
  filtersSection(),
  {
    titleKey: 'explore.sections.chart',
    tab: 'customize',
    controls: [
      c('donut', 'checkbox'),
      c('inner_radius', 'number', {
        min: 0,
        max: 90,
        step: 5,
        visibleWhen: (p) => p.donut === true,
      }),
      c('label_type', 'select', {
        options: [
          opt('name', 'explore.options.labelName'),
          opt('value', 'explore.options.labelValue'),
          opt('percent', 'explore.options.labelPercent'),
          opt('name_value', 'explore.options.labelNameValue'),
          opt('name_percent', 'explore.options.labelNamePercent'),
          opt('none', 'explore.options.labelNone'),
        ],
      }),
      c('rose_type', 'select', {
        options: [
          opt('none', 'explore.options.roseNone'),
          opt('radius', 'explore.options.roseRadius'),
          opt('area', 'explore.options.roseArea'),
        ],
      }),
      c('others_threshold', 'number', {
        min: 0,
        max: 100,
        step: 1,
        descriptionKey: controlDescription('others_threshold'),
      }),
    ],
  },
  appearanceSection(),
]

export function pieDefaults(): Omit<PieParams, 'datasource' | 'viz_type'> {
  return {
    ...commonDefaults(),
    row_limit: 25,
    groupby: null,
    metric: null,
    sort_desc: true,
    donut: false,
    inner_radius: 40,
    label_type: 'name_percent',
    rose_type: 'none',
    others_threshold: 0,
    legend_position: 'right',
  }
}
