import { ROW_LIMIT_OPTIONS } from '../../types/query'
import type { ControlPanelSection, PivotParams } from '../../types/viz'
import { c, filtersSection, opt, temporalColumnVisible, timeSection } from '../shared/controls'
import { commonDefaults } from '../shared/params'

export const pivotControlPanel: ControlPanelSection[] = [
  {
    titleKey: 'explore.sections.query',
    tab: 'data',
    controls: [
      c('groupbyRows', 'columns', { multiple: true, required: true, columnKind: 'groupby' }),
      c('groupbyColumns', 'columns', { multiple: true, columnKind: 'groupby' }),
      c('metrics', 'metrics', { multiple: true, required: true }),
      c('metrics_layout', 'select', {
        options: [
          opt('COLUMNS', 'explore.options.metricsColumns'),
          opt('ROWS', 'explore.options.metricsRows'),
        ],
      }),
      c('row_limit', 'row_limit', { options: ROW_LIMIT_OPTIONS.map((v) => opt(v)) }),
    ],
  },
  timeSection(temporalColumnVisible('groupbyRows', 'groupbyColumns')),
  filtersSection(),
  {
    titleKey: 'explore.sections.totals',
    tab: 'customize',
    controls: [
      c('row_totals', 'checkbox'),
      c('col_totals', 'checkbox'),
      c('row_subtotals', 'checkbox'),
      c('col_subtotals', 'checkbox'),
    ],
  },
  {
    titleKey: 'explore.sections.appearance',
    tab: 'customize',
    controls: [
      c('show_title', 'checkbox'),
      c('heatmap_cells', 'checkbox'),
      c('number_format', 'number_format'),
      c('date_format', 'date_format'),
    ],
  },
]

export function pivotDefaults(): Omit<PivotParams, 'datasource' | 'viz_type'> {
  return {
    ...commonDefaults(),
    show_legend: false,
    groupbyRows: [],
    groupbyColumns: [],
    metrics: [],
    metrics_layout: 'COLUMNS',
    row_totals: true,
    col_totals: true,
    row_subtotals: false,
    col_subtotals: false,
    heatmap_cells: false,
  }
}
