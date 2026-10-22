import type {
  AdhocMetric,
  Chart,
  ChartParams,
  Dashboard,
  DashboardItem,
  DashboardMetadata,
  DashboardPosition,
  Database,
  Dataset,
  DatasetColumn,
  DatasetMetric,
  GenericDataType,
  GridLayoutItem,
  Id,
  NativeFilter,
  QueryContext,
  QueryObject,
  VizType,
} from '../contract'
import { createRng, type Rng } from './prng'
import type { MockTables, Row } from './schema'

/** Fixed time base of the seed data (keeps screenshots stable). */
export const SEED_NOW = new Date('2026-06-30T00:00:00Z')
export const SEED = 42

const DAY = 86_400_000
const HOUR = 3_600_000
const SEED_CHANGED_ON = '2026-06-29T12:00:00.000Z'

// ---------------------------------------------------------------------------------------------
// Databases & datasets
// ---------------------------------------------------------------------------------------------

export const DATASET_IDS = { sales: 1, web_traffic: 2, employees: 3, inventory: 4 } as const

let columnSeq = 0
function col(
  column_name: string,
  type: string,
  type_generic: GenericDataType,
  opts: Partial<
    Pick<DatasetColumn, 'groupby' | 'filterable' | 'verbose_name' | 'description'>
  > = {},
): DatasetColumn {
  columnSeq += 1
  return {
    id: columnSeq,
    column_name,
    verbose_name: opts.verbose_name ?? null,
    type,
    type_generic,
    is_dttm: type_generic === 2,
    groupby: opts.groupby ?? true,
    filterable: opts.filterable ?? true,
    description: opts.description ?? null,
  }
}

let metricSeq = 0
function met(
  metric_name: string,
  expression: string,
  d3format: string | null = null,
  verbose_name: string | null = null,
): DatasetMetric {
  metricSeq += 1
  return { id: metricSeq, metric_name, verbose_name, expression, d3format, description: null }
}

function buildDatabases(): Database[] {
  return [
    { id: 1, database_name: 'analytics', backend: 'postgresql' },
    { id: 2, database_name: 'warehouse', backend: 'duckdb' },
  ]
}

function buildDatasets(): Dataset[] {
  columnSeq = 0
  metricSeq = 0
  const analytics = { id: 1, database_name: 'analytics' }
  const warehouse = { id: 2, database_name: 'warehouse' }
  return [
    {
      id: DATASET_IDS.sales,
      table_name: 'sales',
      schema: 'public',
      database: analytics,
      description: 'Orders of the last two years (one row per order line).',
      main_dttm_col: 'order_date',
      columns: [
        col('order_id', 'BIGINT', 0, { groupby: false }),
        col('order_date', 'TIMESTAMP', 2),
        col('region', 'VARCHAR', 1),
        col('country', 'VARCHAR', 1),
        col('product_line', 'VARCHAR', 1),
        col('channel', 'VARCHAR', 1),
        col('quantity', 'INTEGER', 0),
        col('unit_price', 'NUMERIC(10,2)', 0),
        col('revenue', 'NUMERIC(12,2)', 0),
        col('is_returned', 'BOOLEAN', 3),
      ],
      metrics: [
        met('count', 'COUNT(*)', ',d', 'Count'),
        met('total_revenue', 'SUM(revenue)', '€,.2f', 'Total revenue'),
        met('avg_order_value', 'AVG(revenue)', '€,.2f', 'Avg. order value'),
      ],
      changed_on: SEED_CHANGED_ON,
    },
    {
      id: DATASET_IDS.web_traffic,
      table_name: 'web_traffic',
      schema: 'public',
      database: analytics,
      description: 'Hourly visits per page and device (90 days).',
      main_dttm_col: 'ts',
      columns: [
        col('ts', 'TIMESTAMP', 2),
        col('page', 'VARCHAR', 1),
        col('device', 'VARCHAR', 1),
        col('visits', 'INTEGER', 0),
        col('bounce_rate', 'DOUBLE PRECISION', 0),
      ],
      metrics: [
        met('total_visits', 'SUM(visits)', ',d', 'Total visits'),
        met('avg_bounce_rate', 'AVG(bounce_rate)', '.1%', 'Avg. bounce rate'),
      ],
      changed_on: SEED_CHANGED_ON,
    },
    {
      id: DATASET_IDS.employees,
      table_name: 'employees',
      schema: 'hr',
      database: analytics,
      description: 'Employee master data.',
      main_dttm_col: 'hire_date',
      columns: [
        col('employee_id', 'BIGINT', 0, { groupby: false }),
        col('department', 'VARCHAR', 1),
        col('level', 'VARCHAR', 1),
        col('salary', 'NUMERIC(10,2)', 0),
        col('hire_date', 'DATE', 2),
        col('remote', 'BOOLEAN', 3),
      ],
      metrics: [
        met('headcount', 'COUNT(*)', ',d', 'Headcount'),
        met('avg_salary', 'AVG(salary)', '€,.0f', 'Avg. salary'),
      ],
      changed_on: SEED_CHANGED_ON,
    },
    {
      id: DATASET_IDS.inventory,
      table_name: 'inventory',
      schema: 'main',
      database: warehouse,
      description: 'Stock per SKU and warehouse.',
      main_dttm_col: 'last_restock',
      columns: [
        col('sku', 'VARCHAR', 1),
        col('product_line', 'VARCHAR', 1),
        col('warehouse', 'VARCHAR', 1),
        col('stock', 'INTEGER', 0),
        col('reorder_level', 'INTEGER', 0),
        col('unit_cost', 'DECIMAL(10,2)', 0),
        col('last_restock', 'TIMESTAMP', 2),
      ],
      metrics: [met('total_stock', 'SUM(stock)', ',d', 'Total stock')],
      changed_on: SEED_CHANGED_ON,
    },
  ]
}

// ---------------------------------------------------------------------------------------------
// Fact rows
// ---------------------------------------------------------------------------------------------

export const REGIONS: Record<string, string[]> = {
  EMEA: ['Germany', 'France', 'United Kingdom', 'Spain', 'Italy'],
  APAC: ['Japan', 'Australia', 'India', 'Singapore'],
  AMER: ['United States', 'Canada'],
  LATAM: ['Brazil', 'Mexico', 'Argentina', 'Chile'],
}
export const PRODUCT_LINES: ReadonlyArray<readonly [string, number]> = [
  ['Classic Cars', 120],
  ['Motorcycles', 85],
  ['Planes', 95],
  ['Ships', 70],
  ['Trains', 55],
  ['Trucks and Buses', 100],
]

const round2 = (n: number) => Math.round(n * 100) / 100

function salesRows(rng: Rng, now: Date): Row[] {
  const end = now.getTime()
  const start = end - 730 * DAY
  const dates: number[] = []
  for (let i = 0; i < 5000; i += 1) {
    // slightly more orders in recent months (growth)
    const t = Math.pow(rng.next(), 0.85)
    dates.push(Math.floor((start + t * (end - start - 1)) / 60_000) * 60_000)
  }
  dates.sort((a, b) => a - b)
  return dates.map((orderDate, i) => {
    const region = rng.weighted([
      ['EMEA', 0.35],
      ['AMER', 0.3],
      ['APAC', 0.22],
      ['LATAM', 0.13],
    ] as const)
    const country = rng.pick(REGIONS[region] ?? [])
    const [productLine, basePrice] = rng.pick(PRODUCT_LINES)
    const quantity = rng.int(1, 20)
    const unitPrice = round2(basePrice * (0.85 + 0.3 * rng.next()))
    const channel = rng.chance(0.01)
      ? null
      : rng.weighted([
          ['Online', 0.5],
          ['Retail', 0.35],
          ['Partner', 0.15],
        ] as const)
    return {
      order_id: 100_001 + i,
      order_date: orderDate,
      region,
      country,
      product_line: productLine,
      channel,
      quantity,
      unit_price: unitPrice,
      revenue: round2(quantity * unitPrice),
      is_returned: rng.chance(0.06),
    }
  })
}

const PAGES: ReadonlyArray<readonly [string, number, number]> = [
  ['/home', 120, 0.35],
  ['/products', 80, 0.42],
  ['/pricing', 45, 0.3],
  ['/blog', 60, 0.58],
  ['/contact', 15, 0.25],
]
const DEVICES: ReadonlyArray<readonly [string, number]> = [
  ['desktop', 1],
  ['mobile', 0.8],
  ['tablet', 0.2],
]

function webTrafficRows(rng: Rng, now: Date): Row[] {
  const end = now.getTime()
  const start = end - 90 * DAY
  const rows: Row[] = []
  for (let ts = start; ts < end; ts += HOUR) {
    const d = new Date(ts)
    const hour = d.getUTCHours()
    const weekday = d.getUTCDay()
    const daily = 0.25 + 0.75 * Math.max(0, Math.sin(((hour - 6) / 24) * 2 * Math.PI))
    const weekly = weekday === 0 || weekday === 6 ? 0.7 : 1
    for (const [page, base, bounce] of PAGES) {
      for (const [device, factor] of DEVICES) {
        const visits = Math.max(
          0,
          Math.round(base * factor * daily * weekly * (0.8 + 0.4 * rng.next())),
        )
        const bounceRate = Math.min(0.95, Math.max(0.05, rng.normal(bounce, 0.05)))
        rows.push({ ts, page, device, visits, bounce_rate: Math.round(bounceRate * 1000) / 1000 })
      }
    }
  }
  return rows
}

const DEPARTMENTS: ReadonlyArray<readonly [string, number]> = [
  ['Engineering', 70_000],
  ['Sales', 55_000],
  ['Marketing', 52_000],
  ['Finance', 60_000],
  ['HR', 48_000],
  ['Support', 42_000],
]
const LEVELS: ReadonlyArray<readonly [string, number]> = [
  ['Junior', 0.75],
  ['Mid', 1],
  ['Senior', 1.3],
  ['Lead', 1.6],
]

function employeeRows(rng: Rng, now: Date): Row[] {
  const start = Date.UTC(2015, 0, 1)
  const span = now.getTime() - start
  return Array.from({ length: 300 }, (_, i) => {
    const [department, base] = rng.pick(DEPARTMENTS)
    const [level, factor] = rng.weighted([
      [LEVELS[0]!, 0.3],
      [LEVELS[1]!, 0.35],
      [LEVELS[2]!, 0.25],
      [LEVELS[3]!, 0.1],
    ] as const)
    const hire = start + Math.floor(rng.next() * span)
    return {
      employee_id: 1001 + i,
      department,
      level,
      salary: Math.round(base * factor * (0.9 + 0.2 * rng.next())),
      hire_date: Math.floor(hire / DAY) * DAY,
      remote: rng.chance(0.4),
    }
  })
}

function inventoryRows(rng: Rng, now: Date): Row[] {
  const warehouses = ['Berlin', 'Rotterdam', 'Singapore', 'Chicago']
  const rows: Row[] = []
  let sku = 1
  for (const [productLine, basePrice] of PRODUCT_LINES) {
    for (let i = 0; i < 10; i += 1) {
      for (const warehouse of warehouses) {
        rows.push({
          sku: `SKU-${String(sku).padStart(4, '0')}`,
          product_line: productLine,
          warehouse,
          stock: rng.int(0, 500),
          reorder_level: rng.int(20, 80),
          unit_cost: round2(basePrice * 0.55 * (0.9 + 0.2 * rng.next())),
          last_restock: now.getTime() - rng.int(0, 60) * DAY - rng.int(0, 23) * HOUR,
        })
      }
      sku += 1
    }
  }
  return rows
}

/** Generates all fact tables deterministically (mulberry32, seed 42). */
export function generateFacts(now: Date = SEED_NOW): Map<Id, Row[]> {
  const rng = createRng(SEED)
  return new Map<Id, Row[]>([
    [DATASET_IDS.sales, salesRows(rng, now)],
    [DATASET_IDS.web_traffic, webTrafficRows(rng, now)],
    [DATASET_IDS.employees, employeeRows(rng, now)],
    [DATASET_IDS.inventory, inventoryRows(rng, now)],
  ])
}

// ---------------------------------------------------------------------------------------------
// Charts
// ---------------------------------------------------------------------------------------------

export function adhoc(
  aggregate: AdhocMetric['aggregate'],
  column: string | null,
  optionName: string,
): AdhocMetric {
  return {
    expressionType: 'SIMPLE',
    aggregate,
    column: column === null ? null : { column_name: column },
    label: `${aggregate}(${column ?? '*'})`,
    hasCustomLabel: false,
    optionName,
  }
}

function common(datasetId: Id, vizType: VizType, granularity: string | null): ChartParams {
  return {
    viz_type: vizType,
    datasource: `${datasetId}__table`,
    adhoc_filters: [],
    granularity_sqla: granularity,
    time_range: 'No filter',
    time_grain_sqla: null,
    row_limit: 10000,
    show_title: true,
    color_scheme: 'qdDefault',
    number_format: 'SMART_NUMBER',
    date_format: 'smart_date',
    show_legend: true,
    legend_position: 'top',
  }
}

const xyDefaults = {
  series: null,
  orderby: [],
  series_limit: 0,
  series_limit_metric: null,
  x_axis_title: '',
  y_axis_title: '',
  zoom: false,
}

function query(datasetId: Id, queries: QueryObject[], formData: ChartParams): QueryContext {
  return {
    datasource: { id: datasetId, type: 'table' },
    queries,
    result_format: 'json',
    result_type: 'full',
    form_data: formData,
  }
}

interface ChartSeed {
  id: Id
  slice_name: string
  description: string | null
  datasetId: Id
  params: ChartParams
  queries: QueryObject[]
}

const SUM_REVENUE = adhoc('SUM', 'revenue', 'metric_sum_revenue')
const SUM_QUANTITY = adhoc('SUM', 'quantity', 'metric_sum_quantity')

function chartSeeds(): ChartSeed[] {
  const sales = DATASET_IDS.sales
  const web = DATASET_IDS.web_traffic
  const base = (vizType: VizType) => common(sales, vizType, 'order_date')
  const noTime = { granularity: 'order_date', time_range: 'No filter' }
  return [
    {
      id: 1,
      slice_name: 'Revenue by Region',
      description: 'Total revenue per sales region.',
      datasetId: sales,
      params: {
        ...base('bar'),
        ...xyDefaults,
        x_axis: 'region',
        metrics: ['total_revenue'],
        orderby: [['total_revenue', false]],
        orientation: 'vertical',
        stack: 'none',
        show_value: false,
      },
      queries: [
        {
          columns: ['region'],
          metrics: ['total_revenue'],
          filters: [],
          ...noTime,
          time_grain: null,
          orderby: [['total_revenue', false]],
          row_limit: 10000,
        },
      ],
    },
    {
      id: 2,
      slice_name: 'Monthly Revenue by Region',
      description: 'Revenue trend per month, one line per region.',
      datasetId: sales,
      params: {
        ...base('line'),
        ...xyDefaults,
        x_axis: 'order_date',
        time_grain_sqla: 'P1M',
        metrics: [SUM_REVENUE],
        series: 'region',
        series_type: 'smooth',
        area: false,
        stack: 'none',
        markers: true,
        null_handling: 'gap',
      },
      queries: [
        {
          columns: ['order_date', 'region'],
          metrics: [SUM_REVENUE],
          filters: [],
          ...noTime,
          time_grain: 'P1M',
          orderby: [['order_date', true]],
          row_limit: 10000,
          is_timeseries: true,
        },
      ],
    },
    {
      id: 3,
      slice_name: 'Revenue Share by Product Line',
      description: null,
      datasetId: sales,
      params: {
        ...base('pie'),
        groupby: 'product_line',
        metric: 'total_revenue',
        row_limit: 25,
        sort_desc: true,
        donut: true,
        inner_radius: 40,
        label_type: 'name_percent',
        rose_type: 'none',
        others_threshold: 0,
        legend_position: 'right',
      },
      queries: [
        {
          columns: ['product_line'],
          metrics: ['total_revenue'],
          filters: [],
          ...noTime,
          time_grain: null,
          orderby: [['total_revenue', false]],
          row_limit: 25,
        },
        {
          columns: [],
          metrics: ['total_revenue'],
          filters: [],
          ...noTime,
          time_grain: null,
          row_limit: 1,
        },
      ],
    },
    {
      id: 4,
      slice_name: 'Total Revenue',
      description: 'Monthly revenue with change vs. previous month.',
      datasetId: sales,
      params: {
        ...base('big_number'),
        metric: 'total_revenue',
        show_trend: true,
        time_grain_sqla: 'P1M',
        compare_lag: 1,
        subheader: '',
        show_sparkline: true,
        increase_is_good: true,
        number_format: '€,.2f',
      },
      queries: [
        {
          columns: ['order_date'],
          metrics: ['total_revenue'],
          filters: [],
          ...noTime,
          time_grain: 'P1M',
          orderby: [['order_date', false]],
          row_limit: 10000,
          is_timeseries: true,
        },
      ],
    },
    {
      id: 5,
      slice_name: 'Revenue by Country',
      description: 'Aggregated orders per country.',
      datasetId: sales,
      params: {
        ...base('table'),
        query_mode: 'aggregate',
        groupby: ['region', 'country'],
        metrics: ['count', 'total_revenue'],
        all_columns: [],
        orderby: [['total_revenue', false]],
        row_limit: 1000,
        server_pagination: false,
        page_length: 10,
        column_width: null,
        column_formats: {},
        conditional_formatting: [
          { column: 'total_revenue', operator: '>', value: 400000, color: '#2e7d32' },
        ],
        show_totals: true,
      },
      queries: [
        {
          columns: ['region', 'country'],
          metrics: ['count', 'total_revenue'],
          filters: [],
          ...noTime,
          time_grain: null,
          orderby: [['total_revenue', false]],
          row_limit: 1000,
        },
        {
          columns: [],
          metrics: ['count', 'total_revenue'],
          filters: [],
          ...noTime,
          time_grain: null,
          row_limit: 1,
        },
      ],
    },
    {
      id: 6,
      slice_name: 'Quantity vs. Revenue per Country',
      description: null,
      datasetId: sales,
      params: {
        ...base('scatter'),
        x_metric: SUM_QUANTITY,
        y_metric: SUM_REVENUE,
        size_metric: 'count',
        entity: 'country',
        series: 'region',
        log_x: false,
        log_y: false,
        min_symbol_size: 8,
        max_symbol_size: 40,
        x_axis_title: '',
        y_axis_title: '',
      },
      queries: [
        {
          columns: ['country', 'region'],
          metrics: [SUM_QUANTITY, SUM_REVENUE, 'count'],
          filters: [],
          ...noTime,
          time_grain: null,
          row_limit: 10000,
        },
      ],
    },
    {
      id: 7,
      slice_name: 'Revenue Heatmap: Region × Product Line',
      description: null,
      datasetId: sales,
      params: {
        ...base('heatmap'),
        x_axis: 'product_line',
        y_axis: 'region',
        metric: 'total_revenue',
        linear_color_scheme: 'blues',
        normalize_across: 'heatmap',
        show_values: false,
        legend_position: 'bottom',
      },
      queries: [
        {
          columns: ['product_line', 'region'],
          metrics: ['total_revenue'],
          filters: [],
          ...noTime,
          time_grain: null,
          row_limit: 10000,
        },
      ],
    },
    {
      id: 8,
      slice_name: 'Revenue Pivot: Region × Channel',
      description: null,
      datasetId: sales,
      params: {
        ...base('pivot_table'),
        groupbyRows: ['region'],
        groupbyColumns: ['channel'],
        metrics: ['total_revenue'],
        metrics_layout: 'COLUMNS',
        row_totals: true,
        col_totals: true,
        row_subtotals: false,
        col_subtotals: false,
        heatmap_cells: false,
        number_format: '€,.0f',
      },
      queries: [
        {
          columns: ['region', 'channel'],
          metrics: ['total_revenue'],
          filters: [],
          ...noTime,
          time_grain: null,
          row_limit: 10000,
        },
        {
          columns: ['region'],
          metrics: ['total_revenue'],
          filters: [],
          ...noTime,
          time_grain: null,
          row_limit: 10000,
        },
        {
          columns: ['channel'],
          metrics: ['total_revenue'],
          filters: [],
          ...noTime,
          time_grain: null,
          row_limit: 10000,
        },
        {
          columns: [],
          metrics: ['total_revenue'],
          filters: [],
          ...noTime,
          time_grain: null,
          row_limit: 10000,
        },
      ],
    },
    {
      id: 9,
      slice_name: 'Daily Visits by Device',
      description: null,
      datasetId: web,
      params: {
        ...common(web, 'line', 'ts'),
        ...xyDefaults,
        x_axis: 'ts',
        time_grain_sqla: 'P1D',
        metrics: ['total_visits'],
        series: 'device',
        series_type: 'line',
        area: true,
        stack: 'stack',
        markers: false,
        null_handling: 'zero',
        zoom: true,
      },
      queries: [
        {
          columns: ['ts', 'device'],
          metrics: ['total_visits'],
          filters: [],
          granularity: 'ts',
          time_range: 'No filter',
          time_grain: 'P1D',
          orderby: [['ts', true]],
          row_limit: 10000,
          is_timeseries: true,
        },
      ],
    },
    {
      id: 10,
      slice_name: 'Bounce Rate by Page',
      description: null,
      datasetId: web,
      params: {
        ...common(web, 'bar', 'ts'),
        ...xyDefaults,
        x_axis: 'page',
        metrics: ['avg_bounce_rate'],
        orderby: [['avg_bounce_rate', false]],
        number_format: '.1%',
        orientation: 'horizontal',
        stack: 'none',
        show_value: true,
        show_legend: false,
      },
      queries: [
        {
          columns: ['page'],
          metrics: ['avg_bounce_rate'],
          filters: [],
          granularity: 'ts',
          time_range: 'No filter',
          time_grain: null,
          orderby: [['avg_bounce_rate', false]],
          row_limit: 10000,
        },
      ],
    },
  ]
}

function buildCharts(): Chart[] {
  return chartSeeds().map((s) => ({
    id: s.id,
    slice_name: s.slice_name,
    description: s.description,
    viz_type: s.params.viz_type,
    datasource_id: s.datasetId,
    datasource_type: 'table',
    params: s.params,
    query_context: query(s.datasetId, s.queries, s.params),
    cache_timeout: null,
    changed_on: SEED_CHANGED_ON,
    version: 1,
    dashboards: [],
  }))
}

// ---------------------------------------------------------------------------------------------
// Dashboards
// ---------------------------------------------------------------------------------------------

export const DEFAULT_SIZES = {
  chart: { w: 6, h: 8 },
  big_number: { w: 3, h: 4 },
  markdown: { w: 4, h: 4 },
} as const

export function emptyPosition(): DashboardPosition {
  return { version: 1, columns: 12, rowHeight: 50, items: [], layout: [] }
}

export function defaultMetadata(): DashboardMetadata {
  return {
    refresh_frequency: 0,
    native_filter_configuration: [],
    color_scheme: null,
    timed_refresh_immune_slices: [],
  }
}

function place(i: string, x: number, y: number, w: number, h: number): GridLayoutItem {
  return { i, x, y, w, h, minW: 2, minH: 2 }
}

function chartItem(id: string, chartId: Id): DashboardItem {
  return { id, type: 'chart', chartId }
}

function salesOverview(): Dashboard {
  const items: DashboardItem[] = [
    {
      id: 'md-intro',
      type: 'markdown',
      markdown:
        '## Sales Overview\n\nRevenue, orders and product mix of the **last two years**. Use the filters on the left to narrow down regions and time.',
      background: 'card',
    },
    chartItem('chart-4', 4),
    chartItem('chart-1', 1),
    chartItem('chart-2', 2),
    chartItem('chart-3', 3),
    chartItem('chart-6', 6),
    chartItem('chart-7', 7),
    chartItem('chart-8', 8),
    chartItem('chart-5', 5),
    {
      id: 'md-notes',
      type: 'markdown',
      markdown:
        '### Notes\n\n- Revenue = quantity × unit price\n- Returns are included\n- Data source: [analytics.sales](https://example.com/sales)',
      background: 'card',
    },
  ]
  const layout: GridLayoutItem[] = [
    place('md-intro', 0, 0, 8, 4),
    place('chart-4', 8, 0, 4, 4),
    place('chart-1', 0, 4, 6, 8),
    place('chart-2', 6, 4, 6, 8),
    place('chart-3', 0, 12, 4, 8),
    place('chart-6', 4, 12, 8, 8),
    place('chart-7', 0, 20, 6, 8),
    place('chart-8', 6, 20, 6, 8),
    place('chart-5', 0, 28, 8, 8),
    place('md-notes', 8, 28, 4, 8),
  ]
  const filters: NativeFilter[] = [
    {
      id: 'NATIVE_FILTER-region',
      name: 'Region',
      filterType: 'filter_select',
      targets: [{ datasetId: DATASET_IDS.sales, column: { name: 'region' } }],
      controlValues: {
        multiSelect: true,
        enableEmptyFilter: false,
        defaultToFirstItem: false,
        sortAscending: true,
      },
      defaultDataMask: { filterState: { value: null } },
      cascadeParentIds: [],
      scope: { rootPath: ['ROOT_ID'], excluded: [] },
    },
    {
      id: 'NATIVE_FILTER-time',
      name: 'Zeitraum',
      filterType: 'filter_time',
      targets: [{ datasetId: DATASET_IDS.sales }],
      controlValues: {},
      defaultDataMask: { filterState: { value: 'No filter' } },
      cascadeParentIds: [],
      scope: { rootPath: ['ROOT_ID'], excluded: [] },
    },
    {
      id: 'NATIVE_FILTER-timegrain',
      name: 'Time Grain',
      filterType: 'filter_timegrain',
      targets: [{ datasetId: DATASET_IDS.sales }],
      controlValues: {},
      defaultDataMask: { filterState: { value: null } },
      cascadeParentIds: [],
      scope: { rootPath: ['ROOT_ID'], excluded: [] },
    },
  ]
  return {
    id: 1,
    dashboard_title: 'Sales Overview',
    slug: 'sales-overview',
    description: 'Revenue and orders across regions, products and channels.',
    published: true,
    css: null,
    position_json: { ...emptyPosition(), items, layout },
    json_metadata: { ...defaultMetadata(), native_filter_configuration: filters },
    charts: [],
    changed_on: SEED_CHANGED_ON,
    version: 1,
  }
}

function webTraffic(): Dashboard {
  return {
    id: 2,
    dashboard_title: 'Web Traffic',
    slug: 'web-traffic',
    description: 'Visits and bounce rates, refreshed every 30 seconds.',
    published: true,
    css: null,
    position_json: {
      ...emptyPosition(),
      items: [chartItem('chart-9', 9), chartItem('chart-10', 10)],
      layout: [place('chart-9', 0, 0, 8, 8), place('chart-10', 8, 0, 4, 8)],
    },
    json_metadata: { ...defaultMetadata(), refresh_frequency: 30 },
    charts: [],
    changed_on: SEED_CHANGED_ON,
    version: 1,
  }
}

function emptyDashboard(): Dashboard {
  return {
    id: 3,
    dashboard_title: 'Leeres Dashboard',
    slug: 'empty',
    description: null,
    published: false,
    css: null,
    position_json: emptyPosition(),
    json_metadata: defaultMetadata(),
    charts: [],
    changed_on: SEED_CHANGED_ON,
    version: 1,
  }
}

/** Seed state of the metadata tables. */
export function seedTables(): MockTables {
  return {
    databases: buildDatabases(),
    datasets: buildDatasets(),
    charts: buildCharts(),
    dashboards: [salesOverview(), webTraffic(), emptyDashboard()],
  }
}
