<template>
  <div class="qd-native-filter" :data-testid="`qd-native-filter-${filter.id}`">
    <div class="qd-native-filter__label text-caption text-weight-medium row items-center no-wrap">
      <span class="ellipsis">{{ filter.name }}</span>
      <span
        v-if="filter.controlValues.enableEmptyFilter"
        class="text-negative q-ml-xs"
        :title="t('qd.filters.required')"
        >*</span
      >
      <q-icon v-if="filter.description" name="info_outline" size="14px" class="q-ml-xs">
        <q-tooltip>{{ filter.description }}</q-tooltip>
      </q-icon>
    </div>

    <q-select
      v-if="filter.filterType === 'filter_select'"
      :model-value="selectValue"
      dense
      outlined
      clearable
      use-input
      options-dense
      input-debounce="250"
      :multiple="Boolean(filter.controlValues.multiSelect)"
      :use-chips="Boolean(filter.controlValues.multiSelect)"
      :options="options"
      :loading="loading"
      :placeholder="hasValue ? undefined : t('qd.filters.selectPlaceholder')"
      :aria-label="filter.name"
      :error="required && !hasValue"
      :data-testid="`qd-native-filter-input-${filter.id}`"
      @filter="loadOptions"
      @update:model-value="onSelect"
    />

    <div v-else-if="filter.filterType === 'filter_range'" class="column q-gutter-xs">
      <q-range
        v-if="bounds"
        :model-value="rangeModel"
        :min="bounds.min"
        :max="bounds.max"
        :step="rangeStep"
        label
        :aria-label="filter.name"
        :data-testid="`qd-native-filter-input-${filter.id}`"
        @update:model-value="(v) => v && emit('update', [v.min, v.max])"
      />
      <div class="row no-wrap q-gutter-xs">
        <q-input
          :model-value="rangeValue[0]"
          type="number"
          dense
          outlined
          clearable
          class="col"
          :label="t('qd.filters.min')"
          @update:model-value="(v) => emit('update', [toNumber(v), rangeValue[1]])"
        />
        <q-input
          :model-value="rangeValue[1]"
          type="number"
          dense
          outlined
          clearable
          class="col"
          :label="t('qd.filters.max')"
          @update:model-value="(v) => emit('update', [rangeValue[0], toNumber(v)])"
        />
      </div>
    </div>

    <time-range-control
      v-else-if="filter.filterType === 'filter_time'"
      :model-value="typeof value === 'string' ? value : 'No filter'"
      :label="filter.name"
      @update:model-value="(v) => emit('update', v)"
    />

    <q-select
      v-else
      :model-value="value"
      dense
      outlined
      clearable
      emit-value
      map-options
      options-dense
      :options="filter.filterType === 'filter_timegrain' ? grainOptions : columnOptions"
      :aria-label="filter.name"
      :error="required && !hasValue"
      :data-testid="`qd-native-filter-input-${filter.id}`"
      @update:model-value="(v) => emit('update', v ?? null)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDashboardApi } from '../../composables/useDashboardApi'
import { useDatasetStore } from '../../stores/datasets'
import type { NativeFilter } from '../../types/domain'
import { TIME_GRAINS } from '../../types/query'
import { cascadeFilters, isEmptyFilterValue, type FilterValues } from '../../utils/native-filters'
import TimeRangeControl from '../explore/controls/TimeRangeControl.vue'

type Scalar = string | number | boolean

const props = defineProps<{
  filter: NativeFilter
  value: unknown
  all: NativeFilter[]
  values: FilterValues
}>()
const emit = defineEmits<{ update: [unknown] }>()
const { t } = useI18n()
const datasets = useDatasetStore()
const api = useDashboardApi()

const options = shallowRef<Scalar[]>([])
const loading = ref(false)
const bounds = ref<{ min: number; max: number } | null>(null)

const target = computed(() => props.filter.targets[0])
const column = computed(() => target.value?.column?.name ?? null)
const required = computed(() => Boolean(props.filter.controlValues.enableEmptyFilter))
const hasValue = computed(() => !isEmptyFilterValue(props.filter, props.value))
const selectValue = computed(() => {
  const v = props.value
  if (props.filter.controlValues.multiSelect)
    return Array.isArray(v) ? v : v === null || v === undefined ? [] : [v]
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null)
})
const rangeValue = computed<[number | null, number | null]>(() => {
  const v = Array.isArray(props.value) ? props.value : []
  return [typeof v[0] === 'number' ? v[0] : null, typeof v[1] === 'number' ? v[1] : null]
})
const rangeModel = computed(() => ({
  min: rangeValue.value[0] ?? bounds.value?.min ?? 0,
  max: rangeValue.value[1] ?? bounds.value?.max ?? 0,
}))
const rangeStep = computed(() => {
  const span = (bounds.value?.max ?? 1) - (bounds.value?.min ?? 0)
  return span > 100 ? Math.round(span / 100) : span > 10 ? 1 : 0.1
})
const grainOptions = computed(() =>
  TIME_GRAINS.map((g) => ({ value: g, label: t(`qd.grains.${g}`) })),
)
const columnOptions = computed(() => {
  const ds = datasets.get(target.value?.datasetId)
  return (ds?.columns ?? [])
    .filter((c) => c.is_dttm)
    .map((c) => ({ value: c.column_name, label: c.verbose_name ?? c.column_name }))
})

const toNumber = (v: string | number | null) => (v === null || v === '' ? null : Number(v))

function sortOptions(values: Scalar[]): Scalar[] {
  const dir = props.filter.controlValues.sortAscending === false ? -1 : 1
  return [...values].sort((a, b) => (a < b ? -dir : a > b ? dir : 0))
}

/** Values via `/column/values` (server side search; cascading parents restrict the values). */
function loadOptions(search: string, update: (fn: () => void) => void): void {
  const ds = target.value?.datasetId
  if (!ds || !column.value) {
    update(() => (options.value = []))
    return
  }
  loading.value = true
  datasets
    .fetchColumnValues(ds, column.value, search, {
      limit: 200,
      filters: cascadeFilters(props.filter, props.all, props.values, datasets.get(ds)),
    })
    .then((values) =>
      update(() => (options.value = sortOptions(values.filter((v): v is Scalar => v !== null)))),
    )
    .catch(() => update(() => (options.value = [])))
    .finally(() => (loading.value = false))
}

function onSelect(v: unknown): void {
  if (props.filter.controlValues.multiSelect)
    emit('update', Array.isArray(v) && v.length > 0 ? v : null)
  else emit('update', v ?? null)
}

/** `filter_range`: bounds from a MIN/MAX query (FR-NF-1). */
async function loadBounds(): Promise<void> {
  const ds = target.value?.datasetId
  const col = column.value
  if (!ds || !col) return
  try {
    const res = await api.chartData.query({
      datasource: { id: ds, type: 'table' },
      queries: [
        {
          columns: [],
          metrics: [
            {
              expressionType: 'SIMPLE',
              aggregate: 'MIN',
              column: { column_name: col },
              label: 'min',
              hasCustomLabel: true,
              optionName: 'min',
            },
            {
              expressionType: 'SIMPLE',
              aggregate: 'MAX',
              column: { column_name: col },
              label: 'max',
              hasCustomLabel: true,
              optionName: 'max',
            },
          ],
          filters: [],
        },
      ],
      result_format: 'json',
      result_type: 'full',
    })
    const row = res.result[0]?.data[0]
    if (typeof row?.min === 'number' && typeof row?.max === 'number') {
      bounds.value = { min: Math.floor(row.min), max: Math.ceil(row.max) }
    }
  } catch {
    bounds.value = null
  }
}

onMounted(() => {
  if (props.filter.filterType === 'filter_range') void loadBounds()
  if (props.filter.filterType === 'filter_timecolumn' && target.value)
    void datasets.fetchOne(target.value.datasetId).catch(() => null)
})
</script>

<style lang="scss">
.qd-native-filter {
  &__label {
    margin-bottom: 4px;
  }
}
</style>
