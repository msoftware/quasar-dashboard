<template>
  <q-select
    :model-value="modelValue"
    dense
    outlined
    options-dense
    emit-value
    map-options
    use-input
    fill-input
    hide-selected
    new-value-mode="add-unique"
    input-debounce="0"
    :options="options"
    :label="label"
    :clearable="clearable"
    :data-testid="testid"
    @update:model-value="(v: string | null) => emit('update:modelValue', v)"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { DATE_FORMATS, NUMBER_FORMATS } from '../../../utils/format'

const props = withDefaults(
  defineProps<{
    modelValue: string | null | undefined
    kind: 'number' | 'date'
    label?: string
    clearable?: boolean
    testid?: string
  }>(),
  { clearable: false, testid: 'qd-format-select' },
)
const emit = defineEmits<{ 'update:modelValue': [string | null] }>()
const { t } = useI18n()

const options = computed(() =>
  (props.kind === 'number' ? NUMBER_FORMATS : DATE_FORMATS).map((f) => ({
    value: f,
    label:
      f === 'SMART_NUMBER'
        ? `${t('qd.explore.options.smartNumber')} (SMART_NUMBER)`
        : f === 'smart_date'
          ? `${t('qd.explore.options.smartDate')} (smart_date)`
          : f,
  })),
)
</script>
