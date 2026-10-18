import { useI18n } from 'vue-i18n'
import { formatDate, formatNumber, formatValue } from '../utils/format'
import type { ResultValue } from '../types/query'

/** Number/date formatting with the active vue-i18n locale (Intl). */
export function useFormat() {
  const { locale } = useI18n()
  return {
    locale,
    number: (v: number | null | undefined, spec?: string | null) =>
      formatNumber(v, spec, locale.value),
    date: (v: number | string | null | undefined, spec?: string | null) =>
      formatDate(v, spec, locale.value),
    value: (
      v: ResultValue | undefined,
      coltype: number | undefined,
      opts: { numberFormat?: string | null; dateFormat?: string | null } = {},
    ) => formatValue(v, coltype, { ...opts, locale: locale.value }),
    time: (d: Date | string | null | undefined) =>
      d
        ? new Intl.DateTimeFormat(locale.value, {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }).format(new Date(d))
        : '',
  }
}
