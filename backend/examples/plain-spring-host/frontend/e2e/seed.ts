import { expect, type APIRequestContext } from '@playwright/test'
import { API } from './fixtures'

/**
 * Charts and dashboards for the tests, created through the REST API as an editor. The parameters
 * are what the chart builder itself saves for the dataset `order_facts` (id 1).
 */
const COMMON = {
  adhoc_filters: [],
  granularity_sqla: 'order_date',
  time_range: 'No filter',
  time_grain_sqla: null,
  row_limit: 10000,
  show_title: true,
  color_scheme: 'qdDefault',
  number_format: 'SMART_NUMBER',
  date_format: 'smart_date',
  show_legend: false,
  legend_position: 'top',
  datasource: '1__table',
}

const BASE_QUERY = {
  filters: [],
  granularity: 'order_date',
  time_range: 'No filter',
  time_grain: null,
}

async function createChart(
  api: APIRequestContext,
  name: string,
  vizType: string,
  params: Record<string, unknown>,
  query: Record<string, unknown>,
): Promise<number> {
  const response = await api.post(`${API}/chart/`, {
    data: {
      slice_name: name,
      description: null,
      viz_type: vizType,
      datasource_id: 1,
      datasource_type: 'table',
      params: { ...COMMON, ...params, viz_type: vizType },
      query_context: {
        datasource: { id: 1, type: 'table' },
        queries: [{ ...BASE_QUERY, ...query }],
        result_format: 'json',
        result_type: 'full',
      },
    },
  })
  expect(response.status(), `create chart ${name}`).toBe(201)
  return ((await response.json()) as { id: number }).id
}

/** A table: one row per value of `groupby` with the saved metrics. */
export function createTableChart(
  api: APIRequestContext,
  name: string,
  groupby: string[],
  metrics: string[],
): Promise<number> {
  return createChart(
    api,
    name,
    'table',
    {
      query_mode: 'aggregate',
      groupby,
      metrics,
      all_columns: [],
      orderby: [],
      server_pagination: false,
      page_length: 25,
      column_width: null,
      column_formats: {},
      conditional_formatting: [],
      show_totals: false,
    },
    { columns: groupby, metrics, row_limit: 10000 },
  )
}

/** A single number without trend, formatted with two decimals. */
export function createBigNumberChart(
  api: APIRequestContext,
  name: string,
  metric: string,
): Promise<number> {
  return createChart(
    api,
    name,
    'big_number',
    {
      time_grain_sqla: 'P1D',
      number_format: ',.2f',
      metric,
      show_trend: false,
      compare_lag: 1,
      subheader: '',
      show_sparkline: true,
      increase_is_good: true,
    },
    { columns: [], metrics: [metric], row_limit: 1 },
  )
}

/** A select filter on `region` of `order_facts` that acts on every chart. */
export const REGION_FILTER = {
  id: 'NATIVE_FILTER-region',
  name: 'Region',
  filterType: 'filter_select',
  targets: [{ datasetId: 1, column: { name: 'region' } }],
  controlValues: {
    multiSelect: true,
    enableEmptyFilter: false,
    searchAllOptions: false,
    inverseSelection: false,
  },
  defaultDataMask: { filterState: { value: null } },
  cascadeParentIds: [],
  scope: { rootPath: ['ROOT_ID'], excluded: [] },
}

export interface DashboardSeed {
  title: string
  slug: string
  published?: boolean
  /** Chart ids, laid out left to right. */
  charts: number[]
  filters?: unknown[]
}

export async function createDashboard(
  api: APIRequestContext,
  seed: DashboardSeed,
): Promise<number> {
  const width = Math.floor(12 / Math.max(1, seed.charts.length))
  const response = await api.post(`${API}/dashboard/`, {
    data: {
      dashboard_title: seed.title,
      slug: seed.slug,
      published: seed.published ?? true,
      position_json: {
        version: 1,
        columns: 12,
        rowHeight: 50,
        items: seed.charts.map((id) => ({ id: `chart-${id}`, type: 'chart', chartId: id })),
        layout: seed.charts.map((id, index) => ({
          i: `chart-${id}`,
          x: index * width,
          y: 0,
          w: width,
          h: 7,
          minW: 2,
          minH: 2,
        })),
      },
      json_metadata: { native_filter_configuration: seed.filters ?? [] },
    },
  })
  expect(response.status(), `create dashboard ${seed.title}`).toBe(201)
  return ((await response.json()) as { id: number }).id
}

/**
 * The dashboard most tests read: "Vertrieb" (slug `vertrieb`, published) with a table of revenue
 * and order lines by region, the total revenue as a big number and a region filter.
 */
export async function createSalesDashboard(
  api: APIRequestContext,
): Promise<{ dashboard: number; table: number; total: number }> {
  const table = await createTableChart(
    api,
    'Umsatz je Region',
    ['region'],
    ['revenue', 'order_lines'],
  )
  const total = await createBigNumberChart(api, 'Umsatz gesamt', 'revenue')
  const dashboard = await createDashboard(api, {
    title: 'Vertrieb',
    slug: 'vertrieb',
    charts: [table, total],
    filters: [REGION_FILTER],
  })
  return { dashboard, table, total }
}
