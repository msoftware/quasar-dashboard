import type { DatasetColumn } from '../../types/domain'
import type { FilterOperator, QueryFilter } from '../../types/query'

/** Operators offered per generic column type (FR-EX-5). */
export const OPERATORS_BY_TYPE: Record<
  'string' | 'numeric' | 'boolean' | 'temporal',
  FilterOperator[]
> = {
  string: ['==', '!=', 'IN', 'NOT IN', 'LIKE', 'ILIKE', 'NOT LIKE', 'IS NULL', 'IS NOT NULL'],
  numeric: ['==', '!=', '>', '<', '>=', '<=', 'IN', 'NOT IN', 'IS NULL', 'IS NOT NULL'],
  boolean: ['IS TRUE', 'IS FALSE', 'IS NULL'],
  temporal: ['TEMPORAL_RANGE'],
}

export const NO_VALUE_OPERATORS: readonly FilterOperator[] = [
  'IS NULL',
  'IS NOT NULL',
  'IS TRUE',
  'IS FALSE',
]
export const MULTI_VALUE_OPERATORS: readonly FilterOperator[] = ['IN', 'NOT IN']
export const PATTERN_OPERATORS: readonly FilterOperator[] = [
  'LIKE',
  'ILIKE',
  'NOT LIKE',
  'NOT ILIKE',
]

export function columnKind(
  column: Pick<DatasetColumn, 'type_generic'> | null | undefined,
): keyof typeof OPERATORS_BY_TYPE {
  switch (column?.type_generic) {
    case 0:
      return 'numeric'
    case 2:
      return 'temporal'
    case 3:
      return 'boolean'
    default:
      return 'string'
  }
}

export function operatorsFor(
  column: Pick<DatasetColumn, 'type_generic'> | null | undefined,
): FilterOperator[] {
  return OPERATORS_BY_TYPE[columnKind(column)]
}

/** `true` if the filter is complete (column, operator and – if needed – a value). */
export function isCompleteFilter(f: Partial<QueryFilter>): f is QueryFilter {
  if (!f.col || !f.op) return false
  if (NO_VALUE_OPERATORS.includes(f.op)) return true
  if (MULTI_VALUE_OPERATORS.includes(f.op)) return Array.isArray(f.val) && f.val.length > 0
  if (f.op === 'TEMPORAL_RANGE') return typeof f.val === 'string' && f.val !== ''
  return f.val !== undefined && f.val !== null && f.val !== ''
}
