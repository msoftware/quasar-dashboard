import { ROW_LIMIT_OPTIONS } from '../../types/query'
import type { ChartParams, ControlPanelSection, TableParams } from '../../types/viz'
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

const isAggregate = (p: ChartParams) => p.query_mode !== 'raw'

export const tableControlPanel: ControlPanelSection[] = [
  {
    titleKey: 'explore.sections.query',
    tab: 'data',
    controls: [
      c('query_mode', 'select', {
        options: [opt('aggregate', 'explore.options.aggregate'), opt('raw', 'explore.options.raw')],
        required: true,
      }),
      c('groupby', 'columns', { multiple: true, columnKind: 'groupby', visibleWhen: isAggregate }),
      c('metrics', 'metrics', { multiple: true, required: true, visibleWhen: isAggregate }),
      c('all_columns', 'columns', {
        multiple: true,
        required: true,
        columnKind: 'all',
        visibleWhen: (p) => !isAggregate(p),
      }),
      c('orderby', 'orderby'),
      c('row_limit', 'row_limit', { options: ROW_LIMIT_OPTIONS.map((v) => opt(v)) }),
      c('server_pagination', 'checkbox', {
        descriptionKey: controlDescription('server_pagination'),
      }),
    ],
  },
  timeSection(temporalColumnVisible('groupby')),
  filtersSection(),
  {
    titleKey: 'explore.sections.options',
    tab: 'customize',
    controls: [
      c('page_length', 'select', {
        options: [0, 10, 25, 50, 100].map((v) => (v === 0 ? opt(0, 'common.all') : opt(v))),
      }),
      c('column_width', 'number', { min: 40, max: 600, step: 10, clearable: true }),
      c('show_totals', 'checkbox', { visibleWhen: isAggregate }),
    ],
  },
  {
    titleKey: 'explore.sections.formatting',
    tab: 'customize',
    controls: [
      c('column_formats', 'column_formats', { visibleWhen: isAggregate }),
      c('conditional_formatting', 'conditional_formatting'),
    ],
  },
  appearanceSection({ legend: false }),
]

export function tableDefaults(): Omit<TableParams, 'datasource' | 'viz_type'> {
  return {
    ...commonDefaults(),
    show_legend: false,
    query_mode: 'aggregate',
    groupby: [],
    metrics: [],
    all_columns: [],
    orderby: [],
    server_pagination: false,
    page_length: 25,
    column_width: null,
    column_formats: {},
    conditional_formatting: [],
    show_totals: false,
  }
}
