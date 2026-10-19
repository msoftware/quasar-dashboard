import type { Dataset, FilterValue, QueryFilter, TimeGrain } from '../contract'
import type { ResolvedMetric } from './aggregate'
import { GRAIN_SQL } from './time'

export interface SqlParts {
  dataset: Dataset
  columns: string[]
  metrics: ResolvedMetric[]
  raw: boolean
  grain: { column: string; grain: TimeGrain } | null
  timeFilter: { column: string; from: number | null; to: number | null } | null
  filters: QueryFilter[]
  orderKeys: Array<{ key: string; asc: boolean }>
  /** Metrics used only for sorting (not selected): ordered by their expression. */
  orderMetrics?: ResolvedMetric[]
  rowLimit: number | null
  rowOffset: number
}

const ident = (name: string) =>
  /^[a-z_][a-z0-9_]*$/.test(name) ? name : `"${name.replace(/"/g, '""')}"`

function literal(v: FilterValue | Array<string | number | boolean | null> | undefined): string {
  if (v === undefined || v === null) return 'NULL'
  if (Array.isArray(v)) return `(${v.map(literal).join(', ')})`
  if (typeof v === 'number' || typeof v === 'boolean') return String(v).toUpperCase()
  return `'${v.replace(/'/g, "''")}'`
}

const ts = (ms: number) => `'${new Date(ms).toISOString().slice(0, 19)}'`

function metricSql(m: ResolvedMetric): string {
  if (m.aggregate === 'COUNT_DISTINCT') return `COUNT(DISTINCT ${ident(m.column ?? '*')})`
  return `${m.aggregate}(${m.column === null ? '*' : ident(m.column)})`
}

function filterSql(f: QueryFilter): string {
  const c = ident(f.col)
  switch (f.op) {
    case 'IS NULL':
    case 'IS NOT NULL':
    case 'IS TRUE':
    case 'IS FALSE':
      return `${c} ${f.op}`
    case 'IN':
    case 'NOT IN':
      return `${c} ${f.op} ${literal(Array.isArray(f.val) ? f.val : [f.val ?? null])}`
    case 'TEMPORAL_RANGE':
      return `${c} TEMPORAL_RANGE ${literal(f.val)}`
    default:
      return `${c} ${f.op === '==' ? '=' : f.op} ${literal(f.val)}`
  }
}

/** Readable pseudo SQL for the "Query" tab (never executed). */
export function renderSql(p: SqlParts): string {
  const select: string[] = p.columns.map((c) =>
    p.grain && p.grain.column === c
      ? `date_trunc('${GRAIN_SQL[p.grain.grain]}', ${ident(c)}) AS ${ident(c)}`
      : ident(c),
  )
  if (!p.raw)
    for (const m of p.metrics) select.push(`${metricSql(m)} AS "${m.label.replace(/"/g, '""')}"`)
  const table = p.dataset.schema
    ? `${p.dataset.schema}.${p.dataset.table_name}`
    : p.dataset.table_name
  const lines = [`SELECT ${select.length ? select.join(',\n       ') : '*'}`, `FROM ${table}`]
  const where: string[] = []
  if (p.timeFilter) {
    const c = ident(p.timeFilter.column)
    if (p.timeFilter.from !== null) where.push(`${c} >= ${ts(p.timeFilter.from)}`)
    if (p.timeFilter.to !== null) where.push(`${c} < ${ts(p.timeFilter.to)}`)
  }
  for (const f of p.filters) where.push(filterSql(f))
  if (where.length) lines.push(`WHERE ${where.join('\n  AND ')}`)
  if (!p.raw && p.columns.length)
    lines.push(`GROUP BY ${p.columns.map((_, i) => i + 1).join(', ')}`)
  if (p.orderKeys.length) {
    const expr = (key: string) => {
      const hidden = p.orderMetrics?.find((m) => m.label === key)
      return hidden ? metricSql(hidden) : ident(key)
    }
    lines.push(
      `ORDER BY ${p.orderKeys.map((o) => `${expr(o.key)} ${o.asc ? 'ASC' : 'DESC'}`).join(', ')}`,
    )
  }
  if (p.rowLimit !== null) lines.push(`LIMIT ${p.rowLimit}`)
  if (p.rowOffset) lines.push(`OFFSET ${p.rowOffset}`)
  return lines.join('\n')
}
