<template>
  <div
    class="qd-control"
    :class="{ 'qd-control--error': errors.length > 0 }"
    role="group"
    :aria-label="label"
    :aria-describedby="description ? descriptionId : undefined"
    :data-testid="`qd-control-${control.name}`"
  >
    <div v-if="showLabel" class="qd-control__label text-caption text-weight-medium">
      {{ label
      }}<span v-if="control.required" class="qd-control__required" aria-hidden="true"> *</span>
    </div>

    <metric-control
      v-if="control.type === 'metrics' || control.type === 'metric'"
      :model-value="metricValue"
      :multiple="control.type === 'metrics'"
      :dataset="dataset"
      @update:model-value="set"
    />
    <column-select-control
      v-else-if="
        control.type === 'columns' || control.type === 'column' || control.type === 'granularity'
      "
      :model-value="columnValue"
      :multiple="control.type === 'columns'"
      :kind="control.type === 'granularity' ? 'temporal' : (control.columnKind ?? 'groupby')"
      :dataset="dataset"
      :label="fieldLabel"
      :clearable="control.clearable ?? !control.required"
      :error="errors.length > 0"
      :testid="`qd-input-${control.name}`"
      @update:model-value="set"
    />
    <adhoc-filter-control
      v-else-if="control.type === 'adhoc_filters'"
      :model-value="(value as QueryFilter[]) ?? []"
      :dataset="dataset"
      @update:model-value="set"
    />
    <time-range-control
      v-else-if="control.type === 'time_range'"
      :model-value="value as string"
      :label="label"
      @update:model-value="set"
    />
    <q-select
      v-else-if="control.type === 'time_grain'"
      :model-value="value"
      dense
      outlined
      options-dense
      emit-value
      map-options
      :clearable="control.clearable ?? true"
      :options="grainOptions"
      :label="fieldLabel"
      :error="errors.length > 0"
      :data-testid="`qd-input-${control.name}`"
      @update:model-value="set"
    />
    <order-by-control
      v-else-if="control.type === 'orderby'"
      :model-value="value as OrderBy[]"
      :params="params"
      :dataset="dataset"
      @update:model-value="set"
    />
    <q-select
      v-else-if="control.type === 'row_limit' || control.type === 'select'"
      :model-value="value"
      dense
      outlined
      options-dense
      emit-value
      map-options
      :options="selectOptions"
      :label="fieldLabel"
      :error="errors.length > 0"
      :data-testid="`qd-input-${control.name}`"
      @update:model-value="set"
    />
    <q-toggle
      v-else-if="control.type === 'checkbox'"
      :model-value="Boolean(value)"
      :label="label"
      dense
      :data-testid="`qd-input-${control.name}`"
      @update:model-value="set"
    />
    <q-input
      v-else-if="control.type === 'number'"
      :model-value="numberValue"
      type="number"
      dense
      outlined
      :min="control.min"
      :max="control.max"
      :step="control.step"
      :clearable="control.clearable"
      :label="fieldLabel"
      :error="errors.length > 0"
      :data-testid="`qd-input-${control.name}`"
      @update:model-value="(v) => set(v === null || v === '' ? null : Number(v))"
    />
    <q-input
      v-else-if="control.type === 'text'"
      :model-value="value as string"
      dense
      outlined
      clearable
      :label="fieldLabel"
      :data-testid="`qd-input-${control.name}`"
      @update:model-value="(v) => set(v ?? '')"
    />
    <q-select
      v-else-if="control.type === 'color_scheme'"
      :model-value="value"
      dense
      outlined
      options-dense
      emit-value
      map-options
      :options="schemeOptions"
      :label="fieldLabel"
      :data-testid="`qd-input-${control.name}`"
      @update:model-value="set"
    >
      <template #option="scope">
        <q-item v-bind="scope.itemProps">
          <q-item-section>{{ scope.opt.label }}</q-item-section>
          <q-item-section side>
            <div class="row no-wrap">
              <span
                v-for="color in scope.opt.colors"
                :key="color"
                class="qd-swatch"
                :style="{ background: color }"
              />
            </div>
          </q-item-section>
        </q-item>
      </template>
    </q-select>
    <format-select
      v-else-if="control.type === 'number_format' || control.type === 'date_format'"
      :model-value="value as string"
      :kind="control.type === 'number_format' ? 'number' : 'date'"
      :label="fieldLabel"
      :testid="`qd-input-${control.name}`"
      @update:model-value="set"
    />
    <conditional-formatting-control
      v-else-if="control.type === 'conditional_formatting'"
      :model-value="(value as ConditionalFormattingRule[]) ?? []"
      :columns="numericColumns"
      @update:model-value="set"
    />
    <column-formats-control
      v-else-if="control.type === 'column_formats'"
      :model-value="(value as Record<string, string>) ?? {}"
      :metrics="metricLabels"
      @update:model-value="set"
    />

    <div
      v-if="description"
      :id="descriptionId"
      class="qd-control__description text-caption qd-muted"
      data-testid="qd-control-description"
    >
      {{ description }}
    </div>
    <div
      v-if="warning"
      class="qd-control__warning text-caption row no-wrap items-start q-gutter-x-xs"
      role="status"
      data-testid="qd-control-warning"
    >
      <q-icon name="warning" color="warning" size="16px" aria-hidden="true" />
      <span>{{ warning }}</span>
    </div>
    <div
      v-for="(e, i) in errors"
      :key="i"
      class="qd-control__error text-caption text-negative"
      role="alert"
      data-testid="qd-control-error"
    >
      {{ t(`qd.${e.messageKey}`, e.params ?? {}) }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Dataset } from '../../../types/domain'
import {
  metricLabel,
  TIME_GRAINS,
  type Metric,
  type OrderBy,
  type QueryFilter,
} from '../../../types/query'
import type {
  ChartParams,
  ConditionalFormattingRule,
  ControlConfig,
  ValidationError,
} from '../../../types/viz'
import {
  COLOR_SCHEME_IDS,
  COLOR_SCHEMES,
  SEQUENTIAL_SCHEME_IDS,
  SEQUENTIAL_SCHEMES,
} from '../../../utils/colors'
import AdhocFilterControl from './AdhocFilterControl.vue'
import ColumnFormatsControl from './ColumnFormatsControl.vue'
import ColumnSelectControl from './ColumnSelectControl.vue'
import ConditionalFormattingControl from './ConditionalFormattingControl.vue'
import FormatSelect from './FormatSelect.vue'
import MetricControl from './MetricControl.vue'
import OrderByControl from './OrderByControl.vue'
import TimeRangeControl from './TimeRangeControl.vue'

const props = defineProps<{
  control: ControlConfig
  params: ChartParams
  dataset: Dataset | null
  errors?: ValidationError[]
}>()
const emit = defineEmits<{ update: [string, unknown] }>()
const { t } = useI18n()

const value = computed(() => props.params[props.control.name])
const errors = computed(() => props.errors ?? [])
// typed views of the raw control value (union casts are not allowed in templates)
const metricValue = computed(() => value.value as Metric[] | Metric | null)
const columnValue = computed(() => value.value as string[] | string | null)
const numberValue = computed(() => value.value as number | null)
const label = computed(() => t(`qd.${props.control.labelKey}`))
/** Floating labels mark required fields like the group labels above (" *"). */
const fieldLabel = computed(() => (props.control.required ? `${label.value} *` : label.value))
/** Optional help text (`descriptionKey`), linked to the control group via aria-describedby. */
const description = computed(() =>
  props.control.descriptionKey ? t(`qd.${props.control.descriptionKey}`) : '',
)
const descriptionId = `qd-control-desc-${useId()}`
/** Non-blocking hint (`warningWhen`), e.g. a date format coarser than the time grain. */
const warning = computed(() => {
  const key = props.control.warningWhen?.(props.params)
  return key ? t(`qd.${key}`) : ''
})
/** Inputs with floating labels and toggles render their own label. */
const showLabel = computed(() =>
  [
    'metrics',
    'metric',
    'adhoc_filters',
    'orderby',
    'conditional_formatting',
    'column_formats',
    'time_range',
  ].includes(props.control.type),
)

function set(v: unknown): void {
  emit('update', props.control.name, v)
}

const grainOptions = computed(() =>
  TIME_GRAINS.map((g) => ({ value: g, label: t(`qd.grains.${g}`) })),
)
const selectOptions = computed(() =>
  (props.control.options ?? []).map((o) => ({
    value: o.value,
    label: o.labelKey ? t(`qd.${o.labelKey}`) : (o.label ?? String(o.value)),
  })),
)
const schemeOptions = computed(() =>
  props.control.name === 'linear_color_scheme'
    ? SEQUENTIAL_SCHEME_IDS.map((id) => ({
        value: id,
        label: t(`qd.explore.colorSchemes.${id}`),
        colors: SEQUENTIAL_SCHEMES[id],
      }))
    : COLOR_SCHEME_IDS.map((id) => ({
        value: id,
        label: t(`qd.explore.colorSchemes.${id}`),
        colors: COLOR_SCHEMES[id].slice(0, 6),
      })),
)
const metricLabels = computed(() => {
  const m = props.params.metrics
  return Array.isArray(m) ? (m as Metric[]).map(metricLabel) : []
})
const numericColumns = computed(() => [
  ...metricLabels.value,
  ...(props.dataset?.columns.filter((c) => c.type_generic === 0).map((c) => c.column_name) ?? []),
])
</script>

<style lang="scss">
.qd-control {
  &__label {
    margin-bottom: 4px;
    opacity: 0.85;
  }
  &__required {
    color: var(--q-negative);
  }
  &__description {
    margin-top: 2px;
    line-height: 1.3;
  }
  &__error,
  &__warning {
    margin-top: 2px;
  }
}
.qd-swatch {
  display: inline-block;
  width: 12px;
  height: 12px;
  margin-left: 2px;
  border-radius: 2px;
}
</style>
