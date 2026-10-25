<template>
  <q-badge
    v-if="state.applied.length > 0 || state.rejected.length > 0"
    class="qd-filter-indicator"
    :color="state.applied.length > 0 ? 'primary' : 'grey-7'"
    rounded
    tabindex="0"
    role="status"
    :aria-label="t('qd.filters.indicator.label', { count: state.applied.length })"
    data-testid="qd-filter-indicator"
  >
    <q-icon name="filter_alt" size="12px" class="q-mr-xs" />
    <span data-testid="qd-filter-indicator-count">{{ state.applied.length }}</span>
    <q-tooltip class="qd-filter-indicator__tooltip" max-width="320px">
      <div class="text-weight-medium">{{ t('qd.filters.indicator.applied') }}</div>
      <div v-if="state.applied.length === 0">{{ t('qd.filters.indicator.none') }}</div>
      <div v-for="a in state.applied" :key="a.filterId">{{ a.name }}: {{ describe(a) }}</div>
      <template v-if="state.rejected.length > 0">
        <div class="text-weight-medium q-mt-sm">{{ t('qd.filters.indicator.rejected') }}</div>
        <div v-for="r in state.rejected" :key="r.filterId">
          {{ r.name }} ({{ t(`qd.filters.reasons.${r.reason}`) }})
        </div>
      </template>
    </q-tooltip>
  </q-badge>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useTimeRangeLabel } from '../../composables/useTimeRangeLabel'
import type { AppliedNativeFilter, ChartFilterState } from '../../utils/native-filters'

defineProps<{ state: ChartFilterState }>()
const { t, te } = useI18n()
const timeRange = useTimeRangeLabel()

/** Values as the filter bar shows them: time ranges and grains by name, not as API values. */
function describe(a: AppliedNativeFilter): string {
  const value = a.value
  if (a.filterType === 'filter_time') return timeRange.summary(String(value))
  if (a.filterType === 'filter_timegrain' && te(`qd.grains.${String(value)}`))
    return t(`qd.grains.${String(value)}`)
  if (Array.isArray(value)) return value.map((v) => (v === null ? '∅' : String(v))).join(', ')
  return value === null || value === undefined ? '∅' : String(value)
}
</script>

<style lang="scss">
.qd-filter-indicator {
  cursor: default;
}
</style>
