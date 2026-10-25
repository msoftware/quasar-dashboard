<template>
  <div class="qd-orderby row no-wrap items-center q-gutter-xs" data-testid="qd-orderby">
    <q-select
      class="col"
      :model-value="key"
      outlined
      dense
      options-dense
      emit-value
      map-options
      clearable
      :options="options"
      :label="t('qd.explore.orderby.column')"
      data-testid="qd-orderby-key"
      @update:model-value="(v: string | null) => update(v, ascending)"
    />
    <q-btn-toggle
      :model-value="ascending"
      dense
      unelevated
      no-caps
      toggle-color="primary"
      :disable="!key"
      :options="[
        {
          value: true,
          icon: 'arrow_upward',
          attrs: { 'aria-label': t('qd.common.ascending'), title: t('qd.common.ascending') },
        },
        {
          value: false,
          icon: 'arrow_downward',
          attrs: { 'aria-label': t('qd.common.descending'), title: t('qd.common.descending') },
        },
      ]"
      data-testid="qd-orderby-direction"
      @update:model-value="(v: boolean) => update(key, v)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Dataset } from '../../../types/domain'
import { metricLabel, type Metric, type OrderBy } from '../../../types/query'
import type { ChartParams } from '../../../types/viz'

const METRIC_KEYS = ['metrics', 'metric', 'x_metric', 'y_metric', 'size_metric']

const props = defineProps<{
  modelValue: OrderBy[] | null | undefined
  params: ChartParams
  dataset: Dataset | null
}>()
const emit = defineEmits<{ 'update:modelValue': [OrderBy[]] }>()
const { t } = useI18n()

const first = computed(() => props.modelValue?.[0])
const key = computed(() => (first.value ? metricLabel(first.value[0]) : null))
const ascending = computed(() => first.value?.[1] ?? false)

const options = computed(() => {
  const seen = new Set<string>()
  const out: Array<{ value: string; label: string }> = []
  const push = (value: string, label = value) => {
    if (seen.has(value)) return
    seen.add(value)
    out.push({ value, label })
  }
  // saved metrics and columns are listed by their verbose name, the value stays technical
  const savedMetrics = new Map(props.dataset?.metrics.map((m) => [m.metric_name, m]) ?? [])
  for (const k of METRIC_KEYS) {
    const v = props.params[k]
    const list = (Array.isArray(v) ? v : v ? [v] : []) as Metric[]
    list.forEach((m) => {
      const saved = typeof m === 'string' ? savedMetrics.get(m) : undefined
      push(metricLabel(m), saved?.verbose_name || undefined)
    })
  }
  props.dataset?.metrics.forEach((m) => push(m.metric_name, m.verbose_name || undefined))
  props.dataset?.columns.forEach((c) => push(c.column_name, c.verbose_name || undefined))
  return out
})

function update(k: string | null, asc: boolean): void {
  emit('update:modelValue', k ? [[k, asc]] : [])
}
</script>
