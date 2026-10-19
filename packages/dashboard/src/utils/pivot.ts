import type { GenericDataType } from '../types/domain'
import { metricLabel, type QueryResult, type ResultValue } from '../types/query'
import type { PivotParams } from '../types/viz'

/** A grouping = number of row dimensions × number of column dimensions used by one query. */
export interface PivotGrouping {
  rows: number
  cols: number
}

export type PivotKind = 'value' | 'subtotal' | 'total'

export interface PivotHeaderCell {
  label: string
  colspan: number
  rowspan: number
  kind: PivotKind | 'metric'
}

export interface PivotCell {
  value: number | null
  metric: string
  kind: PivotKind
}

export interface PivotRow {
  /** One entry per row header column; `show: false` = repeated label (visually merged). */
  headers: Array<{ label: string; show: boolean }>
  kind: PivotKind
  cells: PivotCell[]
}

export interface PivotModel {
  /** Label of the top-left corner (row dimensions). */
  corner: string
  /** Number of row header columns. */
  rowHeaderCount: number
  headerRows: PivotHeaderCell[][]
  rows: PivotRow[]
  /** Min/max of the value cells per metric (heatmap coloring). */
  ranges: Record<string, { min: number; max: number }>
}

export interface PivotLabels {
  total: string
  subtotal: string
  format: (value: ResultValue, coltype: GenericDataType | undefined) => string
  /** Display name of a metric header (default: the metric label). */
  metricLabel?: (metric: string) => string
}

const range = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i)

/**
 * Queries of a pivot table: Q0 = rows ∪ cols, Q1 = rows (row totals), Q2 = cols (column totals),
 * Q3 = grand total, followed by the groupings needed for subtotals. Totals are computed by the
 * backend, so they are correct for non-additive metrics (AVG, COUNT_DISTINCT).
 */
export function pivotGroupings(
  p: Pick<PivotParams, 'groupbyRows' | 'groupbyColumns' | 'row_subtotals' | 'col_subtotals'>,
): PivotGrouping[] {
  const n = p.groupbyRows.length
  const m = p.groupbyColumns.length
  const list: PivotGrouping[] = [
    { rows: n, cols: m },
    { rows: n, cols: 0 },
    { rows: 0, cols: m },
    { rows: 0, cols: 0 },
  ]
  const rowLevels = [n, ...(p.row_subtotals ? range(1, n).reverse() : []), 0]
  const colLevels = [m, ...(p.col_subtotals ? range(1, m).reverse() : []), 0]
  for (const i of rowLevels) for (const j of colLevels) list.push({ rows: i, cols: j })
  const seen = new Set<string>()
  return list.filter((g) => {
    const key = `${g.rows}|${g.cols}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

interface Leaf {
  raw: ResultValue[]
  labels: string[]
  kind: PivotKind
}

function compareRaw(a: ResultValue[], b: ResultValue[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i] ?? null
    const y = b[i] ?? null
    if (x === y) continue
    if (x === null) return 1
    if (y === null) return -1
    if (typeof x === 'number' && typeof y === 'number') return x - y
    return String(x).localeCompare(String(y))
  }
  return 0
}

/** Leaves along one axis, with subtotal leaves after each group and an optional total leaf. */
function buildLeaves(
  tuples: Array<{ raw: ResultValue[]; labels: string[] }>,
  depth: number,
  subtotals: boolean,
  total: boolean,
): Leaf[] {
  if (depth === 0) return [{ raw: [], labels: [], kind: 'value' }]
  const sorted = [...tuples].sort((a, b) => compareRaw(a.raw, b.raw))
  const out: Leaf[] = []
  let prev: (typeof sorted)[number] | null = null
  const flush = (from: (typeof sorted)[number], to: (typeof sorted)[number] | null) => {
    if (!subtotals) return
    for (let k = depth - 1; k >= 1; k -= 1) {
      const same = to !== null && compareRaw(from.raw.slice(0, k), to.raw.slice(0, k)) === 0
      if (!same)
        out.push({ raw: from.raw.slice(0, k), labels: from.labels.slice(0, k), kind: 'subtotal' })
    }
  }
  for (const t of sorted) {
    if (prev) flush(prev, t)
    out.push({ ...t, kind: 'value' })
    prev = t
  }
  if (prev) flush(prev, null)
  if (total) out.push({ raw: [], labels: [], kind: 'total' })
  return out
}

/** Pure reshaping of the pivot query results into header rows and body rows. */
export function buildPivot(
  p: PivotParams,
  results: QueryResult[],
  labels: PivotLabels,
): PivotModel {
  const rows = p.groupbyRows
  const cols = p.groupbyColumns
  const metrics = p.metrics.map(metricLabel)
  const groupings = pivotGroupings(p)
  const main = results[0]
  const coltype = (c: string) => {
    const i = main?.colnames.indexOf(c) ?? -1
    return i >= 0 ? main?.coltypes[i] : undefined
  }

  // lookup: grouping + row prefix + column prefix → result row
  const lookup = new Map<string, Record<string, ResultValue>>()
  const key = (i: number, j: number, r: ResultValue[], c: ResultValue[]) =>
    JSON.stringify([i, j, r, c])
  groupings.forEach((g, qi) => {
    for (const row of results[qi]?.data ?? []) {
      const r = rows.slice(0, g.rows).map((c) => row[c] ?? null)
      const c = cols.slice(0, g.cols).map((col) => row[col] ?? null)
      lookup.set(key(g.rows, g.cols, r, c), row)
    }
  })

  const distinct = (dims: string[]) => {
    const seen = new Map<string, { raw: ResultValue[]; labels: string[] }>()
    for (const row of main?.data ?? []) {
      const raw = dims.map((d) => row[d] ?? null)
      const k = JSON.stringify(raw)
      if (!seen.has(k))
        seen.set(k, { raw, labels: dims.map((d, i) => labels.format(raw[i] ?? null, coltype(d))) })
    }
    return [...seen.values()]
  }
  const has = (i: number, j: number) => groupings.some((g) => g.rows === i && g.cols === j)
  const rowLeaves = buildLeaves(
    distinct(rows),
    rows.length,
    p.row_subtotals,
    p.col_totals && rows.length > 0,
  )
  const colLeaves = buildLeaves(
    distinct(cols),
    cols.length,
    p.col_subtotals,
    p.row_totals && cols.length > 0,
  )
  const metricsInColumns = p.metrics_layout !== 'ROWS'

  const value = (r: Leaf, c: Leaf, metric: string): number | null => {
    const i = r.raw.length
    const j = c.raw.length
    if (!has(i, j)) return null
    const v = lookup.get(key(i, j, r.raw, c.raw))?.[metric]
    return typeof v === 'number' ? v : null
  }
  const cellKind = (r: Leaf, c: Leaf): PivotKind =>
    r.kind === 'total' || c.kind === 'total'
      ? 'total'
      : r.kind === 'subtotal' || c.kind === 'subtotal'
        ? 'subtotal'
        : 'value'

  // ---- column header rows ----------------------------------------------------------------------
  const columns: Array<{ leaf: Leaf; metric: string | null }> = colLeaves.flatMap<{
    leaf: Leaf
    metric: string | null
  }>((leaf) =>
    metricsInColumns ? metrics.map((m) => ({ leaf, metric: m })) : [{ leaf, metric: null }],
  )
  const showMetricLevel = metricsInColumns && (metrics.length > 1 || cols.length === 0)
  const headerRows: PivotHeaderCell[][] = []
  for (let level = 0; level < cols.length; level += 1) {
    const cells: PivotHeaderCell[] = []
    let lastKey: string | null = null
    for (const col of columns) {
      const len = col.leaf.raw.length
      if (len < level) continue
      const k =
        len > level
          ? `v:${JSON.stringify(col.leaf.raw.slice(0, level + 1))}`
          : `t:${JSON.stringify(col.leaf.raw)}:${col.leaf.kind}`
      const last = cells[cells.length - 1]
      if (last && k === lastKey) {
        last.colspan += 1
        continue
      }
      lastKey = k
      cells.push(
        len > level
          ? { label: col.leaf.labels[level] ?? '', colspan: 1, rowspan: 1, kind: 'value' }
          : {
              label: col.leaf.kind === 'total' ? labels.total : labels.subtotal,
              colspan: 1,
              rowspan: cols.length - level,
              kind: col.leaf.kind,
            },
      )
    }
    headerRows.push(cells)
  }
  if (showMetricLevel) {
    headerRows.push(
      columns.map((c) => ({
        label: labels.metricLabel?.(c.metric ?? '') ?? c.metric ?? '',
        colspan: 1,
        rowspan: 1,
        kind: 'metric' as const,
      })),
    )
  }
  if (headerRows.length === 0)
    headerRows.push([
      { label: '', colspan: Math.max(1, columns.length), rowspan: 1, kind: 'value' },
    ])

  // ---- body rows -------------------------------------------------------------------------------
  const rowHeaderCount = Math.max(1, rows.length) + (metricsInColumns ? 0 : 1)
  const bodyRows: PivotRow[] = []
  let prevRaw: ResultValue[] | null = null
  for (const leaf of rowLeaves) {
    const variants: Array<string | null> = metricsInColumns ? [null] : metrics
    variants.forEach((metric, mi) => {
      const headers: PivotRow['headers'] = []
      for (let level = 0; level < Math.max(1, rows.length); level += 1) {
        if (leaf.kind === 'value' && level < leaf.raw.length) {
          const same =
            mi > 0 ||
            (prevRaw !== null &&
              leaf.kind === 'value' &&
              compareRaw(prevRaw.slice(0, level + 1), leaf.raw.slice(0, level + 1)) === 0)
          headers.push({ label: leaf.labels[level] ?? '', show: !same })
        } else if (leaf.kind !== 'value' && level === leaf.raw.length) {
          headers.push({
            label: leaf.kind === 'total' ? labels.total : labels.subtotal,
            show: mi === 0,
          })
        } else if (leaf.kind === 'subtotal' && level < leaf.raw.length) {
          headers.push({ label: leaf.labels[level] ?? '', show: false })
        } else {
          headers.push({ label: '', show: false })
        }
      }
      if (!metricsInColumns)
        headers.push({ label: labels.metricLabel?.(metric ?? '') ?? metric ?? '', show: true })
      const cells: PivotCell[] = metricsInColumns
        ? columns.map((c) => ({
            value: value(leaf, c.leaf, c.metric ?? ''),
            metric: c.metric ?? '',
            kind: cellKind(leaf, c.leaf),
          }))
        : colLeaves.map((c) => ({
            value: value(leaf, c, metric ?? ''),
            metric: metric ?? '',
            kind: cellKind(leaf, c),
          }))
      bodyRows.push({ headers, kind: leaf.kind, cells })
    })
    prevRaw = leaf.kind === 'value' ? leaf.raw : null
  }

  const ranges: PivotModel['ranges'] = {}
  for (const row of bodyRows) {
    for (const cell of row.cells) {
      if (cell.kind !== 'value' || cell.value === null) continue
      const r = ranges[cell.metric] ?? { min: Infinity, max: -Infinity }
      ranges[cell.metric] = { min: Math.min(r.min, cell.value), max: Math.max(r.max, cell.value) }
    }
  }

  return {
    corner: rows.join(' / '),
    rowHeaderCount,
    headerRows,
    rows: bodyRows,
    ranges,
  }
}
