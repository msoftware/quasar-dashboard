<template>
  <div class="column q-gutter-sm" data-testid="qd-column-formats">
    <format-select
      v-for="label in metrics"
      :key="label"
      kind="number"
      clearable
      :label="label"
      :model-value="modelValue[label] ?? null"
      @update:model-value="(v) => update(label, v)"
    />
  </div>
</template>

<script setup lang="ts">
import FormatSelect from './FormatSelect.vue'

const props = defineProps<{ modelValue: Record<string, string>; metrics: string[] }>()
const emit = defineEmits<{ 'update:modelValue': [Record<string, string>] }>()

function update(label: string, format: string | null): void {
  const next = { ...props.modelValue }
  if (format) next[label] = format
  else delete next[label]
  emit('update:modelValue', next)
}
</script>
