/**
 * The time range grammar is shared with the backend (mock): client labels/previews and server
 * filtering use exactly the same implementation.
 */
export {
  parseTimeRange,
  parseTimeExpression,
  isValidTimeRange,
  isNoFilter,
  formatUtc,
  startOfUtcDay,
  addUnits,
  parseUnit,
  TimeRangeError,
  NO_FILTER,
  LAST_PRESETS,
  RANGE_SEPARATOR,
} from '@jentsch/mock-backend/shared/time-range'
export type { TimeRangeBounds, TimeUnit } from '@jentsch/mock-backend/shared/time-range'
