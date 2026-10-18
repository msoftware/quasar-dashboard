<template>
  <q-dialog
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    @before-show="init"
  >
    <q-card class="qd-metric-editor" data-testid="qd-metric-editor">
      <q-card-section class="text-h6 q-pb-none">
        {{ initial ? t('qd.explore.metric.edit') : t('qd.explore.metric.add') }}
      </q-card-section>
      <q-tabs
        v-model="tab"
        dense
        no-caps
        align="left"
        active-color="primary"
        indicator-color="primary"
      >
        <q-tab
          name="simple"
          :label="t('qd.explore.metric.simple')"
          data-testid="qd-metric-tab-simple"
        />
        <q-tab
          name="saved"
          :label="t('qd.explore.metric.saved')"
          :disable="savedOptions.length === 0"
          data-testid="qd-metric-tab-saved"
        />
      </q-tabs>
      <q-separator />
      <q-card-section class="column q-gutter-md">
        <template v-if="tab === 'saved'">
          <q-select
            v-model="saved"
            outlined
            dense
            emit-value
            map-options
            options-dense
            :options="savedOptions"
            :label="t('qd.explore.metric.saved')"
            data-testid="qd-metric-saved-select"
          />
        </template>
        <template v-else>
          <q-select
            v-model="column"
            outlined
            dense
            emit-value
            map-options
            options-dense
            :options="columnOptions"
            :label="t('qd.explore.metric.column')"
            data-testid="qd-metric-column"
            @update:model-value="onColumnChange"
          >
            <template #option="scope">
              <q-item v-bind="scope.itemProps">
                <q-item-section avatar>
                  <qd-column-type-icon v-if="scope.opt.type !== null" :type="scope.opt.type" />
                  <q-icon v-else name="functions" />
                </q-item-section>
                <q-item-section>{{ scope.opt.label }}</q-item-section>
              </q-item>
            </template>
          </q-select>
          <q-select
            v-model="aggregate"
            outlined
            dense
            emit-value
            map-options
            options-dense
            :options="aggregateOptions"
            :disable="column === null"
            :label="t('qd.explore.metric.aggregate')"
            data-testid="qd-metric-aggregate"
          />
          <q-input
            v-model="label"
            outlined
            dense
            clearable
            :placeholder="autoLabel"
            :label="t('qd.explore.metric.customLabel')"
            data-testid="qd-metric-label"
          />
        </template>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn
          v-close-popup
          flat
          no-caps
          :label="t('qd.common.cancel')"
          data-testid="qd-metric-cancel"
        />
        <q-btn
          unelevated
          no-caps
          color="primary"
          :label="t('qd.common.save')"
          :disable="!result"
          data-testid="qd-metric-save"
          @click="save"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Dataset } from '../../../types/domain'
import { AGGREGATES, type AggregateFn, type Metric } from '../../../types/query'
import { metricOptionName } from '../../../utils/id'
import QdColumnTypeIcon from '../../common/QdColumnTypeIcon.vue'

/** Pseudo column for COUNT(*). */
const COUNT_STAR = '__count_star__'
const NUMERIC_ONLY: readonly AggregateFn[] = ['SUM', 'AVG', 'MIN', 'MAX']

const props = defineProps<{
  modelValue: boolean
  dataset: Dataset | null
  initial?: Metric | null
}>()
const emit = defineEmits<{ 'update:modelValue': [boolean]; save: [Metric] }>()
const { t } = useI18n()

const tab = ref<'simple' | 'saved'>('simple')
const saved = ref<string | null>(null)
const column = ref<string | null>(null)
const aggregate = ref<AggregateFn | null>(null)
const label = ref<string | null>('')
const optionName = ref('')

const savedOptions = computed(() =>
  (props.dataset?.metrics ?? []).map((m) => ({
    value: m.metric_name,
    label: m.verbose_name ? `${m.verbose_name} (${m.metric_name})` : m.metric_name,
  })),
)
const columnOptions = computed(() => [
  { value: COUNT_STAR, label: t('qd.explore.metric.countStar'), type: null },
  ...(props.dataset?.columns ?? []).map((c) => ({
    value: c.column_name,
    label: c.verbose_name ?? c.column_name,
    type: c.type_generic,
  })),
])
const selectedColumn = computed(
  () => props.dataset?.columns.find((c) => c.column_name === column.value) ?? null,
)
const allowedAggregates = computed<AggregateFn[]>(() => {
  if (column.value === COUNT_STAR) return ['COUNT']
  const numeric = selectedColumn.value?.type_generic === 0
  return AGGREGATES.filter((a) => numeric || !NUMERIC_ONLY.includes(a))
})
const aggregateOptions = computed(() =>
  allowedAggregates.value.map((a) => ({ value: a, label: `${a} · ${t(`qd.aggregates.${a}`)}` })),
)
const autoLabel = computed(() =>
  aggregate.value && column.value
    ? `${aggregate.value}(${column.value === COUNT_STAR ? '*' : column.value})`
    : '',
)

const result = computed<Metric | null>(() => {
  if (tab.value === 'saved') return saved.value
  if (!column.value || !aggregate.value || !allowedAggregates.value.includes(aggregate.value))
    return null
  const custom = (label.value ?? '').trim()
  return {
    expressionType: 'SIMPLE',
    aggregate: aggregate.value,
    column: column.value === COUNT_STAR ? null : { column_name: column.value },
    label: custom || autoLabel.value,
    hasCustomLabel: Boolean(custom) && custom !== autoLabel.value,
    optionName: optionName.value || metricOptionName(),
  }
})

function init(): void {
  const m = props.initial
  optionName.value = typeof m === 'object' && m ? m.optionName : metricOptionName()
  if (typeof m === 'string') {
    tab.value = 'saved'
    saved.value = m
    column.value = null
    aggregate.value = null
    label.value = ''
  } else if (m) {
    tab.value = 'simple'
    column.value = m.column?.column_name ?? COUNT_STAR
    aggregate.value = m.aggregate
    label.value = m.hasCustomLabel ? m.label : ''
    saved.value = null
  } else {
    tab.value = 'simple'
    saved.value = null
    column.value = null
    aggregate.value = null
    label.value = ''
  }
}

function onColumnChange(): void {
  if (!aggregate.value || !allowedAggregates.value.includes(aggregate.value)) {
    aggregate.value =
      column.value === COUNT_STAR
        ? 'COUNT'
        : selectedColumn.value?.type_generic === 0
          ? 'SUM'
          : 'COUNT_DISTINCT'
  }
}

function save(): void {
  if (!result.value) return
  emit('save', result.value)
  emit('update:modelValue', false)
}
</script>

<style lang="scss">
.qd-metric-editor {
  width: 420px;
  max-width: 95vw;
}
</style>
