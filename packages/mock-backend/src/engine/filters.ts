import type { DatasetColumn, FilterOperator, FilterValue, QueryFilter } from '../contract'
import type { Row } from '../db/schema'
import { parseTimeRange, TimeRangeError } from '../shared/time-range'
import { QueryValidationError } from './errors'

type Scalar = string | number | boolean | null
export type RowPredicate = (row: Row) => boolean

export const OPERATORS: readonly FilterOperator[] = [
  '==',
  '!=',
  '>',
  '<',
  '>=',
  '<=',
  'LIKE',
  'NOT LIKE',
  'ILIKE',
  'NOT ILIKE',
  'IS NULL',
  'IS NOT NULL',
  'IN',
  'NOT IN',
  'IS TRUE',
  'IS FALSE',
  'TEMPORAL_RANGE',
]

/** Converts a SQL LIKE pattern (`%`, `_`) into a regular expression. */
export function likeToRegExp(pattern: string, caseInsensitive: boolean): RegExp {
  let source = ''
  for (const ch of pattern) {
    if (ch === '%') source += '.*'
    else if (ch === '_') source += '.'
    else source += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp(`^${source}$`, caseInsensitive ? 'is' : 's')
}

/** Normalizes a filter value to the column's representation (temporal → epoch ms, boolean). */
export function coerceValue(column: DatasetColumn, value: Scalar): Scalar {
  if (value === null) return null
  switch (column.type_generic) {
    case 0: {
      if (typeof value === 'number') return value
      const n = Number(value)
      if (typeof value === 'boolean' || value === '' || Number.isNaN(n)) {
        throw new QueryValidationError(
          `Value "${String(value)}" is not numeric for column "${column.column_name}"`,
        )
      }
      return n
    }
    case 2: {
      if (typeof value === 'number') return value
      const t = Date.parse(String(value))
      if (Number.isNaN(t)) {
        throw new QueryValidationError(
          `Value "${String(value)}" is not a date for column "${column.column_name}"`,
        )
      }
      return t
    }
    case 3:
      if (typeof value === 'boolean') return value
      if (value === 'true' || value === 1) return true
      if (value === 'false' || value === 0) return false
      throw new QueryValidationError(
        `Value "${String(value)}" is not boolean for column "${column.column_name}"`,
      )
    default:
      return String(value)
  }
}

function asArray(val: FilterValue | undefined): Scalar[] {
  if (val === undefined) return []
  return Array.isArray(val) ? val : [val]
}

function requireScalar(f: QueryFilter): Scalar {
  if (f.val === undefined || Array.isArray(f.val)) {
    throw new QueryValidationError(`Operator "${f.op}" on "${f.col}" requires a single value`)
  }
  return f.val
}

/** Total order used for comparisons and sorting (numbers numerically, everything else as text). */
export function compareValues(a: Scalar, b: Scalar): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b)
  const sa = String(a)
  const sb = String(b)
  return sa < sb ? -1 : sa > sb ? 1 : 0
}

/** Builds a row predicate with SQL semantics (comparisons with NULL are false). */
export function buildPredicate(f: QueryFilter, column: DatasetColumn, now: Date): RowPredicate {
  const key = column.column_name
  const get = (row: Row): Scalar => row[key] ?? null
  switch (f.op) {
    case 'IS NULL':
      return (r) => get(r) === null
    case 'IS NOT NULL':
      return (r) => get(r) !== null
    case 'IS TRUE':
      return (r) => get(r) === true
    case 'IS FALSE':
      return (r) => get(r) === false
    case '==':
    case '!=':
    case '>':
    case '<':
    case '>=':
    case '<=': {
      const raw = requireScalar(f)
      if (raw === null) return () => false
      const v = coerceValue(column, raw)
      const op = f.op
      return (r) => {
        const x = get(r)
        if (x === null) return false
        const c = compareValues(x, v)
        switch (op) {
          case '==':
            return c === 0
          case '!=':
            return c !== 0
          case '>':
            return c > 0
          case '<':
            return c < 0
          case '>=':
            return c >= 0
          default:
            return c <= 0
        }
      }
    }
    case 'IN':
    case 'NOT IN': {
      if (f.val === undefined) {
        throw new QueryValidationError(`Operator "${f.op}" on "${f.col}" requires values`)
      }
      const values = asArray(f.val)
        .filter((v) => v !== null)
        .map((v) => coerceValue(column, v))
      const set = new Set(values)
      const negate = f.op === 'NOT IN'
      return (r) => {
        const x = get(r)
        if (x === null) return false
        return negate ? !set.has(x) : set.has(x)
      }
    }
    case 'LIKE':
    case 'NOT LIKE':
    case 'ILIKE':
    case 'NOT ILIKE': {
      const raw = requireScalar(f)
      if (raw === null) return () => false
      const re = likeToRegExp(String(raw), f.op.includes('ILIKE'))
      const negate = f.op.startsWith('NOT')
      return (r) => {
        const x = get(r)
        if (x === null) return false
        return negate ? !re.test(String(x)) : re.test(String(x))
      }
    }
    case 'TEMPORAL_RANGE': {
      const { since, until } = resolveTimeRange(typeof f.val === 'string' ? f.val : null, now)
      return timeRangePredicate(key, since, until)
    }
    default:
      throw new QueryValidationError(`Unknown operator "${String(f.op)}"`, 'INVALID_OPERATOR_ERROR')
  }
}

export function resolveTimeRange(
  expr: string | null,
  now: Date,
): { since: number | null; until: number | null } {
  try {
    const { since, until } = parseTimeRange(expr, now)
    return { since: since?.getTime() ?? null, until: until?.getTime() ?? null }
  } catch (e) {
    if (e instanceof TimeRangeError) {
      throw new QueryValidationError(e.message, 'INVALID_TIME_RANGE_ERROR')
    }
    throw e
  }
}

export function timeRangePredicate(
  key: string,
  since: number | null,
  until: number | null,
): RowPredicate {
  return (r) => {
    const x = r[key]
    if (typeof x !== 'number') return false
    if (since !== null && x < since) return false
    if (until !== null && x >= until) return false
    return true
  }
}
