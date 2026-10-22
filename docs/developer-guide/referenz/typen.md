# Referenz: Typen

Alle Typen werden über `@jentsch/quasar-dashboard` exportiert (`export * from './types'`). Quelle:
`packages/dashboard/src/types/`.

```ts
import type {
  Chart,
  Dashboard,
  QueryContext,
  BarParams,
  VizPlugin,
} from '@jentsch/quasar-dashboard'
```

## Domäne (`types/domain.ts`)

| Typ                                           | Beschreibung                                                                                                                                                |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Id`                                          | `number` – Primärschlüssel aller Ressourcen                                                                                                                 |
| `GenericDataType`                             | `0` numerisch · `1` Text · `2` zeitlich · `3` boolesch (Konstante `GENERIC_TYPE`)                                                                           |
| `Database`                                    | `{ id, database_name, backend }`                                                                                                                            |
| `DatasetColumn`                               | `{ id, column_name, verbose_name, type, type_generic, is_dttm, groupby, filterable, description }`                                                          |
| `DatasetMetric`                               | `{ id, metric_name, verbose_name, expression, d3format, description }`                                                                                      |
| `Dataset`                                     | `{ id, table_name, schema, database, description, main_dttm_col, columns, metrics, changed_on }`                                                            |
| `DatasetListItem`                             | `Dataset` ohne `columns`/`metrics`, mit `column_count`                                                                                                      |
| `Chart`                                       | `{ id, slice_name, description, viz_type, datasource_id, datasource_type: 'table', params, query_context, cache_timeout, changed_on, version, dashboards }` |
| `GridLayoutItem`                              | `{ i, x, y, w, h, minW?, minH? }` – Rastereinheiten                                                                                                         |
| `DashboardItem`                               | `{ id, type: 'chart', chartId, titleOverride? }` \| `{ id, type: 'markdown', markdown, background? }`                                                       |
| `ChartDashboardItem`, `MarkdownDashboardItem` | die beiden Varianten                                                                                                                                        |
| `DashboardPosition`                           | `{ version: 1, columns: 12 \| 24, rowHeight, items, layout }`                                                                                               |
| `NativeFilterType`                            | `'filter_select' \| 'filter_range' \| 'filter_time' \| 'filter_timegrain' \| 'filter_timecolumn'`                                                           |
| `NativeFilterTarget`                          | `{ datasetId, column?: { name } }`                                                                                                                          |
| `NativeFilterControlValues`                   | `{ multiSelect?, enableEmptyFilter?, defaultToFirstItem?, searchAllOptions?, inverseSelection?, sortAscending? }`                                           |
| `NativeFilter`                                | `{ id, name, filterType, description?, targets, controlValues, defaultDataMask, cascadeParentIds, scope }`                                                  |
| `DashboardMetadata`                           | `{ refresh_frequency, native_filter_configuration, color_scheme, timed_refresh_immune_slices }`                                                             |
| `Dashboard`                                   | `{ id, dashboard_title, slug, description, published, css, position_json, json_metadata, charts, changed_on, version }`                                     |
| `DashboardListItem`                           | `Dashboard` ohne `position_json`/`json_metadata`                                                                                                            |
| `DashboardRef`                                | `{ id, slug }` – Payload der Events `open`/`edit` von `QdDashboardList`                                                                                     |
| `ChartItemMenuSlotProps`                      | `{ item: ChartDashboardItem, chart: Chart \| null, editMode }` – Props des Slots `item-menu` von `QdDashboard`                                              |

## Query (`types/query.ts`)

```ts
type AggregateFn = 'COUNT' | 'COUNT_DISTINCT' | 'SUM' | 'AVG' | 'MIN' | 'MAX'

interface AdhocMetric {
  expressionType: 'SIMPLE'
  aggregate: AggregateFn
  column: { column_name: string } | null // null nur für COUNT(*)
  label: string
  hasCustomLabel: boolean
  optionName: string
}
type Metric = string | AdhocMetric // string = metric_name einer gespeicherten Metrik
const metricLabel: (m: Metric) => string // Ergebnisspalte einer Metrik

type FilterOperator =
  | '=='
  | '!='
  | '>'
  | '<'
  | '>='
  | '<='
  | 'LIKE'
  | 'NOT LIKE'
  | 'ILIKE'
  | 'NOT ILIKE'
  | 'IS NULL'
  | 'IS NOT NULL'
  | 'IN'
  | 'NOT IN'
  | 'IS TRUE'
  | 'IS FALSE'
  | 'TEMPORAL_RANGE'
type FilterValue = string | number | boolean | null | Array<string | number | boolean>
interface QueryFilter {
  col: string
  op: FilterOperator
  val?: FilterValue
  isExtra?: boolean
}

type TimeGrain =
  'PT1S' | 'PT1M' | 'PT5M' | 'PT15M' | 'PT30M' | 'PT1H' | 'P1D' | 'P1W' | 'P1M' | 'P3M' | 'P1Y'
type OrderBy = [Metric | string, boolean] // [Schlüssel, aufsteigend]

interface QueryObject {
  columns: string[]
  metrics: Metric[] | null // null = Rohzeilen
  filters: QueryFilter[]
  granularity?: string | null
  time_range?: string | null
  time_grain?: TimeGrain | null
  orderby?: OrderBy[]
  row_limit?: number | null // max. 50000
  row_offset?: number
  series_limit?: number
  series_limit_metric?: Metric
  is_timeseries?: boolean
}

interface QueryContext {
  datasource: { id: Id; type: 'table' }
  queries: QueryObject[]
  result_format: 'json' | 'csv'
  result_type: 'full' | 'samples' | 'query'
  force?: boolean
  form_data?: ChartParams
}

type ResultValue = string | number | boolean | null
interface QueryResult {
  colnames: string[]
  coltypes: GenericDataType[]
  rowcount: number
  data: Array<Record<string, ResultValue>>
  applied_filters: Array<{ column: string }>
  rejected_filters: Array<{ column: string; reason: string }>
  from_dttm: number | null // epoch ms
  to_dttm: number | null
  query?: string
  is_cached: boolean
  queried_dttm: string
}
interface ChartDataResponse {
  result: QueryResult[]
}
```

Konstanten: `AGGREGATES`, `TIME_GRAINS`, `MAX_ROW_LIMIT` (50000), `ROW_LIMIT_OPTIONS`
(`10 … 50000`).

## API (`types/api.ts`)

| Typ                    | Beschreibung                                                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `ApiErrorBody`         | `{ message: string \| Record<string, string[]>, errors?: [...] }`                                                       |
| `ListFilterOperator`   | `'eq' \| 'neq' \| 'ct' \| 'sw' \| 'gt' \| 'lt' \| 'in'`                                                                 |
| `ListFilter`           | `{ col, opr, value }`                                                                                                   |
| `ListQuery`            | `{ filters?, order_column?, order_direction?, page?, page_size? }`                                                      |
| `ListResponse<T>`      | `{ count, ids, result: T[] }`                                                                                           |
| `SingleResponse<T>`    | `{ id, result: T }`                                                                                                     |
| `ColumnValuesResponse` | `{ result: Array<string \| number \| boolean \| null>, count }`                                                         |
| `ChartCreate`          | `{ slice_name, description?, viz_type, datasource_id, datasource_type, params, query_context?, dashboards?, version? }` |
| `DashboardCreate`      | `{ dashboard_title, slug?, description?, published?, css?, position_json?, json_metadata?, version? }`                  |

Konstanten: `DEFAULT_PAGE_SIZE` (25), `MAX_PAGE_SIZE` (100).

## Visualisierung (`types/viz.ts`)

| Typ                                                                       | Beschreibung                                                                                                             |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `BuiltinVizType`                                                          | `'table' \| 'big_number' \| 'bar' \| 'line' \| 'pie' \| 'scatter' \| 'heatmap' \| 'pivot_table'` (Konstante `VIZ_TYPES`) |
| `VizType`                                                                 | `BuiltinVizType` oder ein eigener Name (`string`) – eigene Typen ohne Cast, Editoren schlagen die eingebauten vor        |
| `ChartParams`                                                             | `{ viz_type, datasource: '<id>__table', [control]: unknown }`                                                            |
| `ExtraFormData`                                                           | `{ filters, time_range?, time_grain?, granularity? }` – Überschreibungen aus nativen Filtern                             |
| `ValidationError`                                                         | `{ control, messageKey, params? }`                                                                                       |
| `ControlTab`                                                              | `'data' \| 'customize'`                                                                                                  |
| `ControlType`                                                             | siehe [Control-Panel](../08-visualisierungen/control-panel.md#control-typen)                                             |
| `ColumnKind`                                                              | `'groupby' \| 'temporal' \| 'numeric' \| 'filterable' \| 'all'`                                                          |
| `ControlOption`, `ControlContext`, `ControlConfig`, `ControlPanelSection` | deklarative Controls                                                                                                     |
| `VizComponentProps<P>`                                                    | `{ params, results, width?, height?, dataset? }`                                                                         |
| `VizPlugin<P>`                                                            | siehe [Plugin-Architektur](../08-visualisierungen/README.md#die-schnittstelle)                                           |
| `ColorSchemeId`                                                           | `'qdDefault' \| 'qdPastel' \| 'qdVivid' \| 'qdEarth' \| 'qdMono'`                                                        |
| `SequentialSchemeId`                                                      | `'blues' \| 'greens' \| 'reds' \| 'viridis' \| 'oranges'`                                                                |
| `LegendPosition`                                                          | `'top' \| 'bottom' \| 'left' \| 'right'`                                                                                 |
| `ConditionalOperator`, `ConditionalFormattingRule`                        | bedingte Formatierung der Tabelle                                                                                        |
| `StackMode`                                                               | `'none' \| 'stack' \| 'expand'`                                                                                          |

### Parameter je Typ

| Typ           | Interface         | Eigene Felder (zusätzlich zu `CommonParams`)                                                                                                                                      |
| ------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| alle          | `CommonParams`    | `adhoc_filters`, `granularity_sqla`, `time_range`, `time_grain_sqla`, `row_limit`, `show_title`, `color_scheme`, `number_format`, `date_format`, `show_legend`, `legend_position` |
| `table`       | `TableParams`     | `query_mode`, `groupby`, `metrics`, `all_columns`, `orderby`, `server_pagination`, `page_length`, `column_width`, `column_formats`, `conditional_formatting`, `show_totals`       |
| `big_number`  | `BigNumberParams` | `metric`, `show_trend`, `compare_lag`, `subheader`, `show_sparkline`, `increase_is_good`                                                                                          |
| `bar`, `line` | `XYParams`        | `x_axis`, `metrics`, `series`, `orderby`, `series_limit`, `series_limit_metric`, `x_axis_title`, `y_axis_title`, `zoom`                                                           |
| `bar`         | `BarParams`       | `orientation`, `stack`, `show_value`                                                                                                                                              |
| `line`        | `LineParams`      | `series_type`, `area`, `stack`, `markers`, `null_handling`                                                                                                                        |
| `pie`         | `PieParams`       | `groupby`, `metric`, `sort_desc`, `donut`, `inner_radius`, `label_type`, `rose_type`, `others_threshold`                                                                          |
| `scatter`     | `ScatterParams`   | `x_metric`, `y_metric`, `size_metric`, `entity`, `series`, `log_x`, `log_y`, `min_symbol_size`, `max_symbol_size`, `x_axis_title`, `y_axis_title`                                 |
| `heatmap`     | `HeatmapParams`   | `x_axis`, `y_axis`, `metric`, `linear_color_scheme`, `normalize_across`, `show_values`                                                                                            |
| `pivot_table` | `PivotParams`     | `groupbyRows`, `groupbyColumns`, `metrics`, `metrics_layout`, `row_totals`, `col_totals`, `row_subtotals`, `col_subtotals`, `heatmap_cells`                                       |

`AnyVizParams` ist die Union aller Parametertypen.

## Typen aus Stores und Composables

| Typ                                                                              | Herkunft                                                        |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `QuasarDashboardOptions`                                                         | Plugin-Optionen ([Konfiguration](../03-konfiguration.md))       |
| `ChartDataStatus`, `UseChartDataOptions`                                         | `useChartData`                                                  |
| `UseAutoRefreshOptions`, `UseAutoRefreshReturn`                                  | `useAutoRefresh`                                                |
| `UseNativeFiltersSource`                                                         | `useNativeFilters`                                              |
| `RunStatus`, `SaveChartOptions`                                                  | `useExploreStore`                                               |
| `ChartItemState`, `ChartItemStatus`, `DashboardProperties`, `DashboardViewStore` | `useDashboardViewStore`                                         |
| `VisibilitySource`                                                               | `useAutoRefresh` (Option `visibility`)                          |
| `ChartFilterState`, `FilterValues`, `AppliedNativeFilter`, `RejectReason`        | native Filter (`useNativeFilters`, Filter-Indikator)            |
| `ApiError`, `ApiErrorKind`, `DashboardApi`, `isApiError`, `isAbortError`         | API-Client ([API-Client](../07-api-client.md#fehlerbehandlung)) |

Alle Typen der Tabelle sind aus dem Paket exportiert (ADR-024):

```ts
import type { ChartItemState, RunStatus, DashboardApi } from '@jentsch/quasar-dashboard'
```
