import de from './de'
import en, { type MessageSchema } from './en'
import type { FilterOperator } from '../types/query'

export type { MessageSchema }
export type QdLocale = 'de' | 'en'

/** Library messages per locale, namespaced below `qd`. */
export const messages: Record<QdLocale, MessageSchema> = { de, en }

export { de, en }

/** i18n key (below `qd.operators`) of a filter operator. */
export const OPERATOR_KEYS: Record<FilterOperator, keyof MessageSchema['qd']['operators']> = {
  '==': 'eq',
  '!=': 'neq',
  '>': 'gt',
  '<': 'lt',
  '>=': 'gte',
  '<=': 'lte',
  LIKE: 'like',
  'NOT LIKE': 'notLike',
  ILIKE: 'ilike',
  'NOT ILIKE': 'notIlike',
  'IS NULL': 'isNull',
  'IS NOT NULL': 'isNotNull',
  IN: 'in',
  'NOT IN': 'notIn',
  'IS TRUE': 'isTrue',
  'IS FALSE': 'isFalse',
  TEMPORAL_RANGE: 'temporalRange',
}
