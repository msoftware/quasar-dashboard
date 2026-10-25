<template>
  <q-dialog
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    @before-show="init"
  >
    <q-card class="qd-filter-editor" data-testid="qd-filter-editor">
      <q-card-section class="text-h6">
        {{ initial ? t('qd.explore.filter.edit') : t('qd.explore.filter.add') }}
      </q-card-section>
      <q-card-section class="column q-gutter-md q-pt-none">
        <q-select
          v-model="col"
          outlined
          dense
          emit-value
          map-options
          options-dense
          :options="columnOptions"
          :label="t('qd.explore.filter.column')"
          data-testid="qd-filter-column"
          @update:model-value="onColumnChange"
        >
          <template #option="scope">
            <q-item v-bind="scope.itemProps">
              <q-item-section avatar>
                <qd-column-type-icon :type="scope.opt.type" />
              </q-item-section>
              <q-item-section>{{ scope.opt.label }}</q-item-section>
            </q-item>
          </template>
        </q-select>

        <q-select
          v-model="op"
          outlined
          dense
          emit-value
          map-options
          options-dense
          :options="operatorOptions"
          :label="t('qd.explore.filter.operator')"
          :disable="!col"
          data-testid="qd-filter-operator"
        />

        <template v-if="op && !noValue">
          <time-range-control
            v-if="op === 'TEMPORAL_RANGE'"
            v-model="timeValue"
            :label="t('qd.explore.filter.value')"
          />
          <q-select
            v-else-if="multi"
            v-model="multiValue"
            outlined
            dense
            multiple
            use-chips
            use-input
            options-dense
            input-debounce="200"
            new-value-mode="add-unique"
            :options="valueOptions"
            :loading="loadingValues"
            :label="`${t('qd.explore.filter.values')} *`"
            :error="valueError"
            :error-message="t('qd.validation.required')"
            data-testid="qd-filter-value"
            @blur="valueTouched = true"
            @filter="loadValues"
          />
          <q-input
            v-else-if="kind === 'numeric'"
            v-model.number="numberValue"
            type="number"
            outlined
            dense
            :label="`${t('qd.explore.filter.value')} *`"
            :error="valueError"
            :error-message="t('qd.validation.required')"
            data-testid="qd-filter-value"
            @blur="valueTouched = true"
          />
          <q-input
            v-else-if="pattern"
            v-model="textValue"
            outlined
            dense
            :label="`${t('qd.explore.filter.value')} *`"
            :error="valueError"
            :error-message="t('qd.validation.required')"
            data-testid="qd-filter-value"
            @blur="valueTouched = true"
          />
          <q-select
            v-else
            v-model="textValue"
            outlined
            dense
            use-input
            hide-selected
            fill-input
            options-dense
            input-debounce="200"
            new-value-mode="add"
            :options="valueOptions"
            :loading="loadingValues"
            :label="`${t('qd.explore.filter.value')} *`"
            :error="valueError"
            :error-message="t('qd.validation.required')"
            data-testid="qd-filter-value"
            @blur="valueTouched = true"
            @filter="loadValues"
            @input-value="(v: string) => (textValue = v)"
          />
        </template>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn
          v-close-popup
          flat
          no-caps
          :label="t('qd.common.cancel')"
          data-testid="qd-filter-cancel"
        />
        <q-btn
          unelevated
          no-caps
          color="primary"
          :label="t('qd.common.save')"
          :disable="!result"
          data-testid="qd-filter-save"
          @click="save"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { OPERATOR_KEYS } from '../../../i18n'
import { useDatasetStore } from '../../../stores/datasets'
import type { Dataset } from '../../../types/domain'
import type { FilterOperator, QueryFilter } from '../../../types/query'
import {
  columnKind,
  isCompleteFilter,
  MULTI_VALUE_OPERATORS,
  NO_VALUE_OPERATORS,
  operatorsFor,
  PATTERN_OPERATORS,
} from '../../../viz/shared/operators'
import QdColumnTypeIcon from '../../common/QdColumnTypeIcon.vue'
import TimeRangeControl from './TimeRangeControl.vue'

type Scalar = string | number | boolean

const props = defineProps<{
  modelValue: boolean
  dataset: Dataset | null
  initial?: QueryFilter | null
}>()
const emit = defineEmits<{ 'update:modelValue': [boolean]; save: [QueryFilter] }>()
const { t } = useI18n()
const datasets = useDatasetStore()

const col = ref<string | null>(null)
const op = ref<FilterOperator | null>(null)
const textValue = ref<string | null>(null)
const numberValue = ref<number | null>(null)
const multiValue = ref<Scalar[]>([])
const timeValue = ref<string>('No filter')
const valueOptions = ref<Scalar[]>([])
const loadingValues = ref(false)

const column = computed(
  () => props.dataset?.columns.find((c) => c.column_name === col.value) ?? null,
)
const kind = computed(() => columnKind(column.value))
const noValue = computed(() => op.value !== null && NO_VALUE_OPERATORS.includes(op.value))
const multi = computed(() => op.value !== null && MULTI_VALUE_OPERATORS.includes(op.value))
const pattern = computed(() => op.value !== null && PATTERN_OPERATORS.includes(op.value))

const columnOptions = computed(() =>
  (props.dataset?.columns ?? [])
    .filter((c) => c.filterable)
    .map((c) => ({
      value: c.column_name,
      label: c.verbose_name ?? c.column_name,
      type: c.type_generic,
    })),
)
const operatorOptions = computed(() =>
  operatorsFor(column.value).map((o) => ({
    value: o,
    label: `${o} · ${t(`qd.operators.${OPERATOR_KEYS[o]}`)}`,
  })),
)

function init(): void {
  const f = props.initial
  valueTouched.value = false
  col.value = f?.col ?? null
  op.value = f?.op ?? null
  textValue.value =
    typeof f?.val === 'string'
      ? f.val
      : f?.val != null && !Array.isArray(f.val)
        ? String(f.val)
        : null
  numberValue.value = typeof f?.val === 'number' ? f.val : null
  multiValue.value = Array.isArray(f?.val) ? [...f.val] : []
  timeValue.value = f?.op === 'TEMPORAL_RANGE' && typeof f.val === 'string' ? f.val : 'No filter'
  valueOptions.value = []
}

function onColumnChange(): void {
  const ops = operatorsFor(column.value)
  if (!op.value || !ops.includes(op.value)) op.value = ops[0] ?? null
  textValue.value = null
  numberValue.value = null
  multiValue.value = []
  valueOptions.value = []
}

function loadValues(search: string, update: (fn: () => void) => void): void {
  const ds = props.dataset
  if (!ds || !col.value) {
    update(() => (valueOptions.value = []))
    return
  }
  loadingValues.value = true
  datasets
    .fetchColumnValues(ds.id, col.value, search)
    .then((values) =>
      update(() => (valueOptions.value = values.filter((v): v is Scalar => v !== null))),
    )
    .catch(() => update(() => (valueOptions.value = [])))
    .finally(() => (loadingValues.value = false))
}

const toTyped = (v: Scalar): Scalar =>
  kind.value === 'numeric' && typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))
    ? Number(v)
    : v

const result = computed<QueryFilter | null>(() => {
  if (!col.value || !op.value) return null
  let f: Partial<QueryFilter> = { col: col.value, op: op.value }
  if (!noValue.value) {
    if (op.value === 'TEMPORAL_RANGE') f = { ...f, val: timeValue.value }
    else if (multi.value) f = { ...f, val: multiValue.value.map(toTyped) }
    else if (kind.value === 'numeric' && !pattern.value)
      f = {
        ...f,
        val:
          typeof numberValue.value === 'number' && !Number.isNaN(numberValue.value)
            ? numberValue.value
            : null,
      }
    else f = { ...f, val: textValue.value ?? '' }
  }
  return isCompleteFilter(f) ? f : null
})

/** "Required" appears once the value field was left empty, not right after opening the dialog. */
const valueTouched = ref(false)
watch([col, op], () => (valueTouched.value = false))
const valueError = computed(
  () => valueTouched.value && !!col.value && !!op.value && !noValue.value && !result.value,
)

function save(): void {
  if (!result.value) return
  emit('save', result.value)
  emit('update:modelValue', false)
}
</script>

<style lang="scss">
.qd-filter-editor {
  width: 420px;
  max-width: 95vw;
}
</style>
