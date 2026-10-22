import type { Component } from 'vue'
import type { Dataset } from './domain'
import type { Metric, OrderBy, QueryFilter, QueryObject, QueryResult, TimeGrain } from './query'

/** The visualization types shipped with the library. */
export type BuiltinVizType =
  'table' | 'big_number' | 'bar' | 'line' | 'pie' | 'scatter' | 'heatmap' | 'pivot_table'

/**
 * Visualization type: a built-in one or the `type` of a plugin registered with `registerVizType`.
 * `string & Record<never, never>` accepts any string while keeping editor completion for the
 * built-in names.
 */
export type VizType = BuiltinVizType | (string & Record<never, never>)

/** The built-in types in gallery order (registered plugins: `listVizPlugins()`). */
export const VIZ_TYPES: readonly BuiltinVizType[] = [
  'table',
  'big_number',
  'bar',
  'line',
  'pie',
  'scatter',
  'heatmap',
  'pivot_table',
] as const

/** Form state of a chart (Superset: `form_data`). */
export interface ChartParams {
  viz_type: VizType
  /** `"<id>__table"` */
  datasource: string
  [control: string]: unknown
}

/** Native filter / time overrides of the dashboard, passed to `buildQuery`. */
export interface ExtraFormData {
  filters: QueryFilter[]
  time_range?: string
  time_grain?: TimeGrain
  granularity?: string
}

export interface ValidationError {
  /** Name of the control the error belongs to. */
  control: string
  /** i18n key (below `qd.`) */
  messageKey: string
  params?: Record<string, string | number>
}

export type ControlTab = 'data' | 'customize'

export type ControlType =
  | 'metrics'
  | 'metric'
  | 'columns'
  | 'column'
  | 'adhoc_filters'
  | 'granularity'
  | 'time_grain'
  | 'time_range'
  | 'orderby'
  | 'row_limit'
  | 'select'
  | 'checkbox'
  | 'number'
  | 'text'
  | 'color_scheme'
  | 'number_format'
  | 'date_format'
  | 'conditional_formatting'
  | 'column_formats'

/** Which dataset columns a column control offers. */
export type ColumnKind = 'groupby' | 'temporal' | 'numeric' | 'filterable' | 'all'

export interface ControlOption {
  value: string | number | boolean
  /** i18n key (below `qd.`); if missing, `label` or the value is shown. */
  labelKey?: string
  label?: string
}

export interface ControlContext {
  dataset: Dataset | null
}

/** Declarative control description. */
export interface ControlConfig {
  /** Key in `ChartParams`. */
  name: string
  type: ControlType
  labelKey: string
  /** i18n key (below `qd.`) of a help text shown below the control. */
  descriptionKey?: string
  required?: boolean
  /** For `columns` / `metrics` controls. */
  multiple?: boolean
  /** For `columns` / `column` controls. */
  columnKind?: ColumnKind
  /** For `select` controls. */
  options?: ControlOption[]
  min?: number
  max?: number
  step?: number
  clearable?: boolean
  /** Visibility depending on the current form state. */
  visibleWhen?: (params: ChartParams, ctx: ControlContext) => boolean
  /** Non-blocking hint depending on the form state: i18n key (below `qd.`) or `null`. */
  warningWhen?: (params: ChartParams) => string | null
}

export interface ControlPanelSection {
  titleKey: string
  tab: ControlTab
  controls: ControlConfig[]
}

/** Props every viz component receives. */
export interface VizComponentProps<P extends ChartParams = ChartParams> {
  params: P
  results: QueryResult[]
  width?: number
  height?: number
  dataset?: Dataset | null
}

export interface VizPlugin<P extends ChartParams = ChartParams> {
  type: VizType
  labelKey: string
  icon: string
  controlPanel: ControlPanelSection[]
  defaults: () => Omit<P, 'datasource' | 'viz_type'>
  validate: (p: P, ds: Dataset) => ValidationError[]
  /** extra = native filters / time of the dashboard */
  buildQuery: (p: P, extra: ExtraFormData) => QueryObject[]
  /**
   * Receives {@link VizComponentProps} (`params`, `results`, `width`, `height`, `dataset`).
   * Declare all of them as props, otherwise they fall through as DOM attributes.
   */
  component: Component
  /** Index of the query exported to CSV (default 0). */
  csvQueryIndex?: number
}

// ---------------------------------------------------------------------------------------------
// Parameters per viz type
// ---------------------------------------------------------------------------------------------

export type ColorSchemeId = 'qdDefault' | 'qdPastel' | 'qdVivid' | 'qdEarth' | 'qdMono'
export type SequentialSchemeId = 'blues' | 'greens' | 'reds' | 'viridis' | 'oranges'
export type LegendPosition = 'top' | 'bottom' | 'left' | 'right'
export type ConditionalOperator = '>' | '<' | '>=' | '<=' | '=='

export interface ConditionalFormattingRule {
  column: string
  operator: ConditionalOperator
  value: number
  color: string
}

/** Data/customize controls shared by most viz types. */
export interface CommonParams extends ChartParams {
  adhoc_filters: QueryFilter[]
  granularity_sqla: string | null
  time_range: string
  time_grain_sqla: TimeGrain | null
  row_limit: number
  show_title: boolean
  color_scheme: ColorSchemeId
  number_format: string
  date_format: string
  show_legend: boolean
  legend_position: LegendPosition
}

export interface TableParams extends CommonParams {
  viz_type: 'table'
  query_mode: 'aggregate' | 'raw'
  groupby: string[]
  metrics: Metric[]
  all_columns: string[]
  orderby: OrderBy[]
  server_pagination: boolean
  page_length: number
  column_width: number | null
  column_formats: Record<string, string>
  conditional_formatting: ConditionalFormattingRule[]
  show_totals: boolean
}

export interface BigNumberParams extends CommonParams {
  viz_type: 'big_number'
  metric: Metric | null
  show_trend: boolean
  compare_lag: number
  subheader: string
  show_sparkline: boolean
  increase_is_good: boolean
}

export interface XYParams extends CommonParams {
  x_axis: string | null
  metrics: Metric[]
  series: string | null
  orderby: OrderBy[]
  series_limit: number
  series_limit_metric: Metric | null
  x_axis_title: string
  y_axis_title: string
  zoom: boolean
}

export type StackMode = 'none' | 'stack' | 'expand'

export interface BarParams extends XYParams {
  viz_type: 'bar'
  orientation: 'vertical' | 'horizontal'
  stack: StackMode
  show_value: boolean
}

export interface LineParams extends XYParams {
  viz_type: 'line'
  series_type: 'line' | 'smooth' | 'step'
  area: boolean
  stack: StackMode
  markers: boolean
  null_handling: 'gap' | 'zero' | 'connect'
}

export interface PieParams extends CommonParams {
  viz_type: 'pie'
  groupby: string | null
  metric: Metric | null
  sort_desc: boolean
  donut: boolean
  inner_radius: number
  label_type: 'name' | 'value' | 'percent' | 'name_value' | 'name_percent' | 'none'
  rose_type: 'none' | 'radius' | 'area'
  others_threshold: number
}

export interface ScatterParams extends CommonParams {
  viz_type: 'scatter'
  x_metric: Metric | null
  y_metric: Metric | null
  size_metric: Metric | null
  entity: string | null
  series: string | null
  log_x: boolean
  log_y: boolean
  min_symbol_size: number
  max_symbol_size: number
  x_axis_title: string
  y_axis_title: string
}

export interface HeatmapParams extends CommonParams {
  viz_type: 'heatmap'
  x_axis: string | null
  y_axis: string | null
  metric: Metric | null
  linear_color_scheme: SequentialSchemeId
  normalize_across: 'heatmap' | 'x' | 'y'
  show_values: boolean
}

export interface PivotParams extends CommonParams {
  viz_type: 'pivot_table'
  groupbyRows: string[]
  groupbyColumns: string[]
  metrics: Metric[]
  metrics_layout: 'COLUMNS' | 'ROWS'
  row_totals: boolean
  col_totals: boolean
  row_subtotals: boolean
  col_subtotals: boolean
  heatmap_cells: boolean
}

export type AnyVizParams =
  | TableParams
  | BigNumberParams
  | BarParams
  | LineParams
  | PieParams
  | ScatterParams
  | HeatmapParams
  | PivotParams
