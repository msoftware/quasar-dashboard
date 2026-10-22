import type {
  AggregateFn,
  Dataset,
  DatasetColumn,
  GenericDataType,
  Metric,
  QueryFilter,
  QueryObject,
  QueryResult,
  ResultType,
  ResultValue,
  TimeGrain,
} from '../contract'
import type { Row } from '../db/schema'
import { isNoFilter } from '../shared/time-range'
import { QueryValidationError } from './errors'
import {
  buildPredicate,
  compareValues,
  OPERATORS,
  resolveTimeRange,
  timeRangePredicate,
  type RowPredicate,
} from './filters'
import { renderSql } from './sql'
import { truncateToGrain, VALID_GRAINS } from './time'

/** Upper bound of `row_limit`; also applies when `row_limit` is missing or `null`. */
export const MAX_ROW_LIMIT = 50_000
const AGGREGATES: readonly AggregateFn[] = ['COUNT', 'COUNT_DISTINCT', 'SUM', 'AVG', 'MIN', 'MAX']
const NUMERIC_ONLY: readonly AggregateFn[] = ['SUM', 'AVG', 'MIN', 'MAX']

/** A metric resolved against the dataset. */
export interface ResolvedMetric {
  label: string
  aggregate: AggregateFn
  column: string | null
  /** Hidden metrics are only computed for sorting / series ranking. */
  hidden: boolean
}

export interface ExecuteOptions {
  resultType?: ResultType
  /**
   * Internal callers only (e.g. the column values endpoint): `row_limit: null` means no limit.
   * Requests never set it, so a client cannot fetch more than {@link MAX_ROW_LIMIT} rows.
   */
  unlimited?: boolean
}

const SAVED_METRIC_RE =
  /^(COUNT|SUM|AVG|MIN|MAX)\(\s*(DISTINCT\s+)?(\*|[A-Za-z_][A-Za-z0-9_]*)\s*\)$/i

function metricLabel(m: Metric): string {
  return typeof m === 'string' ? m : m.label
}

/** Resolves a saved or ad-hoc metric (saved metrics are mapped to an ad-hoc definition). */
export function resolveMetric(dataset: Dataset, metric: Metric, hidden = false): ResolvedMetric {
  if (typeof metric === 'string') {
    const saved = dataset.metrics.find((m) => m.metric_name === metric)
    if (!saved) {
      throw new QueryValidationError(`Unknown metric "${metric}"`, 'INVALID_METRIC_ERROR', {
        metric,
      })
    }
    const match = SAVED_METRIC_RE.exec(saved.expression.trim())
    if (!match)
      throw new QueryValidationError(`Unsupported metric expression "${saved.expression}"`)
    const fn = (match[1] ?? '').toUpperCase()
    const distinct = Boolean(match[2])
    const colName = match[3] === '*' ? null : (match[3] ?? null)
    const aggregate = (distinct && fn === 'COUNT' ? 'COUNT_DISTINCT' : fn) as AggregateFn
    return { label: saved.metric_name, aggregate, column: colName, hidden }
  }
  if (metric.expressionType !== 'SIMPLE') {
    throw new QueryValidationError(
      'Only SIMPLE ad-hoc metrics are supported',
      'INVALID_METRIC_ERROR',
    )
  }
  if (!AGGREGATES.includes(metric.aggregate)) {
    throw new QueryValidationError(
      `Unknown aggregate "${String(metric.aggregate)}"`,
      'INVALID_METRIC_ERROR',
    )
  }
  if (!metric.label)
    throw new QueryValidationError('Metric label must not be empty', 'INVALID_METRIC_ERROR')
  const colName = metric.column?.column_name ?? null
  if (colName === null) {
    if (metric.aggregate !== 'COUNT') {
      throw new QueryValidationError(
        `${metric.aggregate} requires a column`,
        'INVALID_METRIC_ERROR',
      )
    }
  } else {
    const column = dataset.columns.find((c) => c.column_name === colName)
    if (!column) {
      throw new QueryValidationError(
        `Unknown column "${colName}" in metric "${metric.label}"`,
        'INVALID_COLUMN_ERROR',
        {
          column: colName,
        },
      )
    }
    if (NUMERIC_ONLY.includes(metric.aggregate) && column.type_generic !== 0) {
      throw new QueryValidationError(
        `${metric.aggregate} requires a numeric column, "${colName}" is not numeric`,
        'INVALID_METRIC_ERROR',
      )
    }
  }
  return { label: metric.label, aggregate: metric.aggregate, column: colName, hidden }
}

/** Removes floating point noise of sums/averages (1440210.040000001 → 1440210.04), any magnitude. */
const round = (n: number) => Number(n.toPrecision(15))

/** Computes an aggregate over rows with SQL NULL semantics. */
export function computeAggregate(
  fn: AggregateFn,
  column: string | null,
  rows: readonly Row[],
): number | null {
  if (fn === 'COUNT' && column === null) return rows.length
  const values: Array<string | number | boolean> = []
  for (const r of rows) {
    const v = column === null ? null : (r[column] ?? null)
    if (v !== null) values.push(v)
  }
  switch (fn) {
    case 'COUNT':
      return values.length
    case 'COUNT_DISTINCT':
      return new Set(values).size
    case 'SUM':
    case 'AVG': {
      const nums = values.filter((v): v is number => typeof v === 'number')
      if (nums.length === 0) return null
      const sum = nums.reduce((a, b) => a + b, 0)
      return round(fn === 'SUM' ? sum : sum / nums.length)
    }
    case 'MIN':
    case 'MAX': {
      const nums = values.filter((v): v is number => typeof v === 'number')
      if (nums.length === 0) return null
      return fn === 'MIN' ? Math.min(...nums) : Math.max(...nums)
    }
  }
}

interface Group {
  values: ResultValue[]
  rows: Row[]
  metrics: Record<string, number | null>
}

type OutRow = Record<string, ResultValue>

/**
 * Executes a semantic query against the fact rows of a dataset. Processing order:
 * time filter → other filters → time grain bucketing → group-by/aggregation → series limit →
 * order by → offset/limit → result metadata and pseudo SQL.
 *
 * @throws QueryValidationError for unknown columns/metrics and invalid parameters (→ 422)
 */
export function executeQuery(
  dataset: Dataset,
  rows: readonly Row[],
  query: QueryObject,
  now: Date,
  options: ExecuteOptions = {},
): QueryResult {
  const resultType = options.resultType ?? 'full'
  const columnsByName = new Map(dataset.columns.map((c) => [c.column_name, c]))
  const getColumn = (name: string, context: string): DatasetColumn => {
    const c = columnsByName.get(name)
    if (!c) {
      throw new QueryValidationError(
        `Unknown column "${name}" (${context})`,
        'INVALID_COLUMN_ERROR',
        {
          column: name,
        },
      )
    }
    return c
  }

  // ---- parameter validation --------------------------------------------------------------
  if (!Array.isArray(query.columns)) throw new QueryValidationError('"columns" must be an array')
  if (!Array.isArray(query.filters ?? []))
    throw new QueryValidationError('"filters" must be an array')
  // a missing limit is the maximum, so no request loads a whole fact table
  const rowLimit = query.row_limit ?? (options.unlimited ? null : MAX_ROW_LIMIT)
  if (
    rowLimit !== null &&
    (!Number.isInteger(rowLimit) || rowLimit < 0 || rowLimit > MAX_ROW_LIMIT)
  ) {
    throw new QueryValidationError(`row_limit must be between 0 and ${MAX_ROW_LIMIT}`)
  }
  const rowOffset = query.row_offset ?? 0
  if (!Number.isInteger(rowOffset) || rowOffset < 0)
    throw new QueryValidationError('row_offset must be >= 0')
  const grain: TimeGrain | null = query.time_grain ?? null
  if (grain !== null && !VALID_GRAINS.has(grain)) {
    throw new QueryValidationError(
      `Unknown time grain "${String(grain)}"`,
      'INVALID_TIME_GRAIN_ERROR',
    )
  }

  const raw = query.metrics === null || resultType === 'samples'
  const metrics: ResolvedMetric[] = raw
    ? []
    : (query.metrics ?? []).map((m) => resolveMetric(dataset, m))
  const labels = new Set<string>()
  for (const m of metrics) {
    if (labels.has(m.label)) {
      throw new QueryValidationError(
        `Duplicate metric label "${m.label}"`,
        'DUPLICATE_METRIC_LABEL_ERROR',
      )
    }
    labels.add(m.label)
  }

  let columns = query.columns.slice()
  if (raw && (columns.length === 0 || (resultType === 'samples' && query.metrics !== null))) {
    columns = dataset.columns.map((c) => c.column_name)
  }
  for (const c of columns) getColumn(c, 'columns')
  if (!raw) {
    for (const c of columns) {
      if (labels.has(c))
        throw new QueryValidationError(`Column "${c}" collides with a metric label`)
    }
  }

  // ---- 1. time filter ------------------------------------------------------------------------
  const applied: string[] = []
  const rejected: Array<{ column: string; reason: string }> = []
  const predicates: RowPredicate[] = []
  let fromDttm: number | null = null
  let toDttm: number | null = null
  let granularity: string | null = null

  if (!isNoFilter(query.time_range)) {
    granularity = query.granularity ?? dataset.main_dttm_col
    if (!granularity) {
      rejected.push({ column: '__time_range', reason: 'no_temporal_column' })
    } else {
      const col = getColumn(granularity, 'granularity')
      if (col.type_generic !== 2)
        throw new QueryValidationError(`Column "${granularity}" is not temporal`)
      const { since, until } = resolveTimeRange(query.time_range ?? null, now)
      fromDttm = since
      toDttm = until
      predicates.push(timeRangePredicate(granularity, since, until))
      applied.push(granularity)
    }
  } else if (query.granularity) {
    granularity = query.granularity
    getColumn(granularity, 'granularity')
  }

  // ---- 2. remaining filters (TEMPORAL_RANGE filters are part of the time filter) --------------
  const filters: QueryFilter[] = query.filters ?? []
  const sortedFilters = [
    ...filters.filter((f) => f.op === 'TEMPORAL_RANGE'),
    ...filters.filter((f) => f.op !== 'TEMPORAL_RANGE'),
  ]
  const appliedFilters: QueryFilter[] = []
  for (const f of sortedFilters) {
    if (!OPERATORS.includes(f.op)) {
      throw new QueryValidationError(`Unknown operator "${String(f.op)}"`, 'INVALID_OPERATOR_ERROR')
    }
    const col = columnsByName.get(f.col)
    if (!col) {
      if (f.isExtra) {
        rejected.push({ column: f.col, reason: 'not_in_datasource' })
        continue
      }
      getColumn(f.col, 'filters')
      continue
    }
    if (f.op === 'TEMPORAL_RANGE') {
      if (col.type_generic !== 2)
        throw new QueryValidationError(`Column "${f.col}" is not temporal`)
      const { since, until } = resolveTimeRange(typeof f.val === 'string' ? f.val : null, now)
      if (since !== null) fromDttm = fromDttm === null ? since : Math.max(fromDttm, since)
      if (until !== null) toDttm = toDttm === null ? until : Math.min(toDttm, until)
    }
    predicates.push(buildPredicate(f, col, now))
    appliedFilters.push(f)
    if (!applied.includes(f.col)) applied.push(f.col)
  }
  const filtered =
    predicates.length === 0 ? rows.slice() : rows.filter((r) => predicates.every((p) => p(r)))

  const coltypeOf = (name: string): GenericDataType => columnsByName.get(name)?.type_generic ?? 1
  let data: OutRow[]
  const orderKeys: Array<{ key: string; asc: boolean }> = []
  const hiddenMetrics: ResolvedMetric[] = []
  const temporalColumn = columns.find((c) => coltypeOf(c) === 2) ?? null

  if (raw) {
    // ---- raw rows ------------------------------------------------------------------------
    data = filtered.map((r) => {
      const out: OutRow = {}
      for (const c of columns) out[c] = r[c] ?? null
      return out
    })
    for (const [key, asc] of query.orderby ?? []) {
      if (typeof key !== 'string' || !columnsByName.has(key)) {
        throw new QueryValidationError(
          `Cannot order raw rows by "${metricLabel(key)}"`,
          'INVALID_ORDERBY_ERROR',
        )
      }
      orderKeys.push({ key, asc })
    }
  } else {
    // ---- 3. time grain bucketing + 4. group-by / aggregation -------------------------------
    const bucketColumn = grain && temporalColumn ? temporalColumn : null

    // metrics only needed for sorting / series ranking
    const extraMetric = (m: Metric): ResolvedMetric => {
      const label = metricLabel(m)
      const existing =
        metrics.find((x) => x.label === label) ?? hiddenMetrics.find((x) => x.label === label)
      if (existing) return existing
      const resolved = resolveMetric(dataset, m, true)
      hiddenMetrics.push(resolved)
      return resolved
    }
    for (const [key, asc] of query.orderby ?? []) {
      if (typeof key === 'string' && columns.includes(key)) {
        orderKeys.push({ key, asc })
      } else if (typeof key === 'string' && labels.has(key)) {
        orderKeys.push({ key, asc })
      } else {
        orderKeys.push({ key: extraMetric(key).label, asc })
      }
    }
    const seriesLimit = query.series_limit ?? 0
    const seriesColumns = columns.slice(1)
    const rankMetric =
      seriesLimit > 0 && seriesColumns.length > 0
        ? query.series_limit_metric
          ? extraMetric(query.series_limit_metric)
          : (metrics[0] ?? null)
        : null

    const allMetrics = [...metrics, ...hiddenMetrics]
    const groups = new Map<string, Group>()
    for (const r of filtered) {
      const values = columns.map((c) => {
        const v = r[c] ?? null
        return c === bucketColumn && typeof v === 'number' && grain ? truncateToGrain(v, grain) : v
      })
      const key = JSON.stringify(values)
      let g = groups.get(key)
      if (!g) {
        g = { values, rows: [], metrics: {} }
        groups.set(key, g)
      }
      g.rows.push(r)
    }
    if (columns.length === 0 && groups.size === 0)
      groups.set('[]', { values: [], rows: [], metrics: {} })
    for (const g of groups.values()) {
      for (const m of allMetrics)
        g.metrics[m.label] = computeAggregate(m.aggregate, m.column, g.rows)
    }
    let groupList = [...groups.values()]

    // ---- 5. series limit (top N series by metric) -----------------------------------------
    if (rankMetric) {
      const seriesIdx = seriesColumns.map((c) => columns.indexOf(c))
      const bySeries = new Map<string, { values: ResultValue[]; rows: Row[] }>()
      for (const g of groupList) {
        const values = seriesIdx.map((i) => g.values[i] ?? null)
        const key = JSON.stringify(values)
        const series = bySeries.get(key) ?? { values, rows: [] }
        series.rows.push(...g.rows)
        bySeries.set(key, series)
      }
      // rank descending (NULL last); ties: the series values ascending, NULL last (like ORDER BY 1 ASC)
      const compareSeries = (a: ResultValue[], b: ResultValue[]) => {
        for (let i = 0; i < a.length; i += 1) {
          const c = compareNullable(a[i] ?? null, b[i] ?? null, true)
          if (c !== 0) return c
        }
        return 0
      }
      const ranked = [...bySeries.entries()]
        .map(([key, s]) => ({
          key,
          values: s.values,
          value: computeAggregate(rankMetric.aggregate, rankMetric.column, s.rows),
        }))
        .sort(
          (a, b) =>
            (b.value ?? -Infinity) - (a.value ?? -Infinity) || compareSeries(a.values, b.values),
        )
      const keep = new Set(ranked.slice(0, seriesLimit).map((x) => x.key))
      groupList = groupList.filter((g) =>
        keep.has(JSON.stringify(seriesIdx.map((i) => g.values[i] ?? null))),
      )
    }

    // default order: group keys ascending (deterministic)
    if (orderKeys.length === 0) {
      groupList.sort((a, b) => {
        for (let i = 0; i < a.values.length; i += 1) {
          const c = compareNullable(a.values[i] ?? null, b.values[i] ?? null, true)
          if (c !== 0) return c
        }
        return 0
      })
    }
    data = groupList.map((g) => {
      const out: OutRow = {}
      columns.forEach((c, i) => (out[c] = g.values[i] ?? null))
      for (const m of allMetrics) out[m.label] = g.metrics[m.label] ?? null
      return out
    })
  }

  // ---- 6. order by -----------------------------------------------------------------------------
  if (orderKeys.length > 0) {
    const keys = orderKeys
    data = data
      .map((row, index) => ({ row, index }))
      .sort((a, b) => {
        for (const { key, asc } of keys) {
          const c = compareNullable(a.row[key] ?? null, b.row[key] ?? null, asc)
          if (c !== 0) return c
        }
        return a.index - b.index
      })
      .map((x) => x.row)
  }

  // ---- 7. offset / limit -----------------------------------------------------------------------
  const total = data.length
  const end = rowLimit === null ? undefined : rowOffset + rowLimit
  data = data.slice(rowOffset, end)
  if (hiddenMetrics.length > 0) {
    const hidden = new Set(hiddenMetrics.map((m) => m.label))
    data = data.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !hidden.has(k))))
  }

  // ---- 8. result metadata -----------------------------------------------------------------------
  const colnames = [...columns, ...metrics.map((m) => m.label)]
  const coltypes: GenericDataType[] = [
    ...columns.map(coltypeOf),
    ...metrics.map((): GenericDataType => 0),
  ]
  const sql = renderSql({
    dataset,
    columns,
    metrics,
    raw,
    grain: !raw && grain && temporalColumn ? { column: temporalColumn, grain } : null,
    timeFilter:
      granularity && (fromDttm !== null || toDttm !== null)
        ? { column: granularity, from: fromDttm, to: toDttm }
        : null,
    filters: appliedFilters,
    orderKeys,
    orderMetrics: hiddenMetrics,
    rowLimit,
    rowOffset,
  })

  return {
    colnames,
    coltypes,
    rowcount: resultType === 'query' ? 0 : resultType === 'samples' ? total : data.length,
    data: resultType === 'query' ? [] : data,
    applied_filters: applied.map((column) => ({ column })),
    rejected_filters: rejected,
    from_dttm: fromDttm,
    to_dttm: toDttm,
    query: sql,
    is_cached: false,
    queried_dttm: now.toISOString(),
  }
}

/** NULLs always sort last. */
function compareNullable(a: ResultValue, b: ResultValue, asc: boolean): number {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  const c = compareValues(a, b)
  return asc ? c : -c
}
