import { useI18n } from 'vue-i18n'
import { formatUtc, isNoFilter, parseTimeRange } from '../utils/time-range'
import { useDashboardOptions } from './useDashboardApi'

/** i18n keys of the "Last …" presets. */
export const TIME_RANGE_PRESET_KEYS: Record<string, string> = {
  'Last day': 'qd.timeRange.lastDay',
  'Last week': 'qd.timeRange.lastWeek',
  'Last month': 'qd.timeRange.lastMonth',
  'Last quarter': 'qd.timeRange.lastQuarter',
  'Last year': 'qd.timeRange.lastYear',
}

/** Human readable time ranges: preset names, otherwise the resolved interval. */
export function useTimeRangeLabel() {
  const { t } = useI18n()
  const options = useDashboardOptions()

  /** Resolved interval (`2026-05-30 ≤ t < 2026-06-30`) or "invalid". */
  function describe(expr: string | null | undefined): { valid: boolean; text: string } {
    if (isNoFilter(expr)) return { valid: true, text: t('qd.timeRange.unbounded') }
    try {
      const { since, until } = parseTimeRange(expr, options.now())
      const from = since ? formatUtc(since) : t('qd.timeRange.openStart')
      const to = until ? formatUtc(until) : t('qd.timeRange.openEnd')
      return { valid: true, text: `${from} ≤ t < ${to}` }
    } catch {
      return { valid: false, text: t('qd.timeRange.invalid') }
    }
  }

  /** Short label of an applied value ("Letztes Jahr", "Kein Filter" or the interval). */
  function summary(expr: string | null | undefined): string {
    if (isNoFilter(expr)) return t('qd.timeRange.noFilter')
    const presetKey = TIME_RANGE_PRESET_KEYS[expr ?? '']
    if (presetKey) return t(presetKey)
    const info = describe(expr)
    return info.valid ? info.text : (expr ?? '')
  }

  return { describe, summary }
}
