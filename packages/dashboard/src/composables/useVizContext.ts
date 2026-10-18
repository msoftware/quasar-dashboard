import { computed, inject } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { QD_TEST_MODE } from '../keys'
import type { TransformContext } from '../viz/shared/chart-options'

/** Reactive `TransformContext` for viz components (locale, dark mode, animations, labels). */
export function useVizContext() {
  const $q = useQuasar()
  const { t, locale } = useI18n()
  const testMode = inject(QD_TEST_MODE, false)
  const context = computed<TransformContext>(() => ({
    locale: locale.value,
    dark: $q.dark.isActive,
    animation: !testMode,
    labels: { others: t('qd.explore.others'), total: t('qd.explore.pivot.total') },
  }))
  return { context, testMode, t }
}
