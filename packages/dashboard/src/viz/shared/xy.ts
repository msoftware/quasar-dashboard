import type { Dataset } from '../../types/domain'
import {
  metricLabel,
  ROW_LIMIT_OPTIONS,
  type OrderBy,
  type QueryObject,
  type QueryResult,
  type ResultValue,
} from '../../types/query'
import type {
  ControlConfig,
  ControlPanelSection,
  ExtraFormData,
  ValidationError,
  XYParams,
} from '../../types/viz'
import { formatAxisNumber, formatCellNumber } from '../../utils/format'
import {
  appearanceSection,
  c,
  controlDescription,
  filtersSection,
  opt,
  temporalColumnVisible,
  timeSection,
} from './controls'
import {
  coltypeOf,
  dimensionLabel,
  metricDisplayName,
  metricFormat,
  NULL_LABEL,
  sharedMetricFormat,
  type TransformContext,
} from './chart-options'
import { commonDefaults } from './params'
import { baseQuery, clean, orderByOrUndefined } from './query'
import {
  validateColumn,
  validateColumns,
  validateMetric,
  validateMetrics,
  validateTimeRange,
} from './validate'

/** Data section shared by bar and line charts. */
export function xyQuerySection(): ControlPanelSection {
  return {
    titleKey: 'explore.sections.query',
    tab: 'data',
    controls: [
      c('x_axis', 'column', { required: true, columnKind: 'groupby' }),
      c('metrics', 'metrics', { multiple: true, required: true }),
      c('series', 'column', { columnKind: 'groupby', clearable: true }),
      c('orderby', 'orderby'),
      c('series_limit', 'number', {
        descriptionKey: controlDescription('series_limit'),
        min: 0,
        max: 100,
        step: 1,
        visibleWhen: (p) => Boolean(p.series),
      }),
      c('series_limit_metric', 'metric', {
        visibleWhen: (p) => Boolean(p.series) && Number(p.series_limit) > 0,
      }),
      c('row_limit', 'row_limit', { options: ROW_LIMIT_OPTIONS.map((v) => opt(v)) }),
    ],
  }
}

export function xyPanel(chartControls: ControlConfig[]): ControlPanelSection[] {
  return [
    xyQuerySection(),
    timeSection(temporalColumnVisible('x_axis')),
    filtersSection(),
    { titleKey: 'explore.sections.chart', tab: 'customize', controls: chartControls },
    {
      titleKey: 'explore.sections.options',
      tab: 'customize',
      controls: [c('x_axis_title', 'text'), c('y_axis_title', 'text'), c('zoom', 'checkbox')],
    },
    appearanceSection(),
  ]
}

export function xyDefaults(): Omit<XYParams, 'datasource' | 'viz_type'> {
  return {
    ...commonDefaults(),
    x_axis: null,
    metrics: [],
    series: null,
    orderby: [],
    series_limit: 0,
    series_limit_metric: null,
    x_axis_title: '',
    y_axis_title: '',
    zoom: false,
  }
}

/** `columns = [x, series?]`; time series are ordered by the x axis ascending. */
export function buildXYQuery(p: XYParams, extra: ExtraFormData): QueryObject[] {
  const base = baseQuery(p, extra)
  const columns = [p.x_axis, p.series].filter((x): x is string => Boolean(x))
  const timeseries = Boolean(p.x_axis) && p.x_axis === base.granularity
  const orderby: OrderBy[] | undefined =
    orderByOrUndefined(p.orderby) ?? (timeseries && p.x_axis ? [[p.x_axis, true]] : undefined)
  return [
    clean({
      columns,
      metrics: p.metrics,
      ...base,
      orderby,
      row_limit: p.row_limit,
      ...(p.series && p.series_limit > 0 && { series_limit: p.series_limit }),
      ...(p.series &&
        p.series_limit > 0 &&
        p.series_limit_metric && { series_limit_metric: p.series_limit_metric }),
      ...(timeseries && { is_timeseries: true }),
    }),
  ]
}

export function validateXY(p: XYParams, ds: Dataset): ValidationError[] {
  return [
    ...validateColumn('x_axis', p.x_axis, ds),
    ...validateMetrics('metrics', p.metrics, ds),
    ...validateColumns('series', p.series ? [p.series] : [], ds),
    ...(p.series_limit_metric
      ? validateMetric('series_limit_metric', p.series_limit_metric, ds)
      : []),
    ...validateTimeRange('time_range', p.time_range),
  ]
}

export interface XYSeries {
  name: string
  /** Metric (result column) of the series. */
  metric: string
  data: Array<number | null>
}

/** Natural label order; the NULL label goes last (like NULLs in the engine). */
export function compareLabels(a: string, b: string, locale: string): number {
  if (a === NULL_LABEL || b === NULL_LABEL) return a === b ? 0 : a === NULL_LABEL ? 1 : -1
  return a.localeCompare(b, locale, { numeric: true })
}

/** Order of raw dimension values: numbers numerically, text naturally, NULL last. */
export function compareRawValues(a: ResultValue, b: ResultValue, locale: string): number {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), locale, { numeric: true })
}

/** Pivots `[x, series?] × metrics` rows into categories and series (client side, FR-VIZ-BAR). */
export function pivotXY(
  p: XYParams,
  result: QueryResult | undefined,
  ctx: TransformContext,
): { categories: string[]; series: XYSeries[] } {
  if (!result) return { categories: [], series: [] }
  const x = p.x_axis ?? ''
  const xType = coltypeOf(result, x)
  const labels = p.metrics.map(metricLabel)
  const catIndex = new Map<string, number>()
  const categories: string[] = []
  const seriesMap = new Map<string, Map<number, number | null>>()
  const seriesOrder: string[] = []
  // sort key per series: dimension value (NULL last) and the configured metric position
  const sortKey = new Map<string, { value: string; metric: number }>()
  const metricOf = new Map<string, string>()
  for (const row of result.data) {
    // categories are keyed by the raw value: two timestamps with the same label (date format
    // coarser than the time grain) stay separate instead of overwriting each other
    const key = JSON.stringify(row[x] ?? null)
    let ci = catIndex.get(key)
    if (ci === undefined) {
      ci = categories.length
      catIndex.set(key, ci)
      categories.push(dimensionLabel(row[x], xType, p, ctx.locale))
    }
    for (const [metricIndex, label] of labels.entries()) {
      const seriesValue = p.series
        ? dimensionLabel(row[p.series], coltypeOf(result, p.series), p, ctx.locale)
        : null
      const display = metricDisplayName(label, ctx)
      const name =
        seriesValue === null
          ? display
          : labels.length > 1
            ? `${seriesValue} · ${display}`
            : seriesValue
      let s = seriesMap.get(name)
      if (!s) {
        s = new Map()
        seriesMap.set(name, s)
        seriesOrder.push(name)
        sortKey.set(name, { value: seriesValue ?? '', metric: metricIndex })
        metricOf.set(name, label)
      }
      const v = row[label]
      s.set(ci, typeof v === 'number' ? v : null)
    }
  }
  // stable legend order: series values sorted, metrics in their configured order
  if (p.series)
    seriesOrder.sort((a, b) => {
      const ka = sortKey.get(a)!
      const kb = sortKey.get(b)!
      return compareLabels(ka.value, kb.value, ctx.locale) || ka.metric - kb.metric
    })
  const series = seriesOrder.map((name) => {
    const values = seriesMap.get(name) ?? new Map<number, number | null>()
    return {
      name,
      metric: metricOf.get(name) ?? '',
      data: categories.map((_, i) => (values.has(i) ? (values.get(i) ?? null) : null)),
    }
  })
  return { categories, series }
}

/** Normalizes stacked series to shares per category (100 % stacking). */
export function expandSeries(series: XYSeries[]): XYSeries[] {
  const length = series[0]?.data.length ?? 0
  const totals = Array.from({ length }, (_, i) =>
    series.reduce((sum, s) => sum + Math.abs(s.data[i] ?? 0), 0),
  )
  return series.map((s) => ({
    ...s,
    data: s.data.map((v, i) => (v === null || !totals[i] ? v : v / (totals[i] ?? 1))),
  }))
}

export const axisLabelColor = (dark: boolean) => (dark ? '#bdbdbd' : '#616161')
export const splitLineColor = (dark: boolean) =>
  dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'

/**
 * Value formatter (percent for 100 % stacks). Without `metric` it formats the value axis (the
 * metrics' common format), with `metric` the values of one series (tooltip, value labels).
 */
export function valueFormatter(
  p: Pick<XYParams, 'number_format' | 'metrics'>,
  ctx: TransformContext,
  expand: boolean,
  metric?: string,
): (v: number) => string {
  const spec = expand
    ? '.0%'
    : metric !== undefined
      ? metricFormat(metric, p.number_format, ctx)
      : sharedMetricFormat(p.metrics.map(metricLabel), p.number_format, ctx)
  // axis ticks stay short; tooltips and value labels show the full value like the table
  return metric === undefined
    ? (v: number) => formatAxisNumber(v, spec, ctx.locale)
    : (v: number) => formatCellNumber(v, spec, ctx.locale)
}

export function zoomOption(
  p: Pick<XYParams, 'zoom'>,
  horizontal: boolean,
): Record<string, unknown>[] | undefined {
  if (!p.zoom) return undefined
  return horizontal
    ? [
        { type: 'inside', yAxisIndex: 0 },
        { type: 'slider', yAxisIndex: 0, right: 4, width: 16 },
      ]
    : [
        { type: 'inside', xAxisIndex: 0 },
        { type: 'slider', xAxisIndex: 0, bottom: 4, height: 16 },
      ]
}
