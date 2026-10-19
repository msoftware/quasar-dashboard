import { computed, inject, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { QD_TEST_MODE } from '../keys'
import type { Dataset } from '../types/domain'
import type { MetricMeta, TransformContext } from '../viz/shared/chart-options'

/** Reactive `TransformContext` for viz components (locale, dark mode, animations, labels). */
export interface VizContext {
  context: ComputedRef<TransformContext>
  testMode: boolean
  /** Translation; `plural` selects the plural form (vue-i18n `a | b | c`). */
  t: (key: string, values?: Record<string, unknown>, plural?: number) => string
}

/** Verbose names and d3formats of the dataset's saved metrics. */
export function metricMetaOf(dataset: Dataset | null | undefined): MetricMeta {
  return Object.fromEntries(
    (dataset?.metrics ?? []).map((m) => [
      m.metric_name,
      { label: m.verbose_name || m.metric_name, format: m.d3format || null },
    ]),
  )
}

export function useVizContext(dataset?: MaybeRefOrGetter<Dataset | null | undefined>): VizContext {
  const $q = useQuasar()
  const { t, locale } = useI18n()
  const testMode = inject(QD_TEST_MODE, false)
  const metrics = computed(() => metricMetaOf(toValue(dataset)))
  const context = computed<TransformContext>(() => ({
    locale: locale.value,
    dark: $q.dark.isActive,
    animation: !testMode,
    labels: {
      others: t('qd.explore.others'),
      total: t('qd.explore.pivot.total'),
      subtotal: t('qd.explore.pivot.subtotal'),
      low: t('qd.explore.scaleLow'),
      high: t('qd.explore.scaleHigh'),
    },
    metrics: metrics.value,
  }))
  return {
    context,
    testMode,
    t: (key, values, plural) =>
      plural !== undefined ? t(key, values ?? {}, plural) : values ? t(key, values) : t(key),
  }
}
