<template>
  <div
    class="qd-column-select"
    :class="{ 'qd-drop-active': dropActive }"
    @dragover="onDragOver"
    @dragleave="dropActive = false"
    @drop="onDrop"
  >
    <q-select
      :model-value="modelValue ?? (multiple ? [] : null)"
      outlined
      dense
      options-dense
      emit-value
      map-options
      :multiple="multiple"
      :use-chips="multiple"
      :clearable="clearable || multiple"
      :options="filteredOptions"
      :label="label"
      :error="error"
      :disable="!dataset"
      use-input
      input-debounce="0"
      :data-testid="testid"
      @filter="onFilter"
      @update:model-value="(v) => emit('update:modelValue', v ?? (multiple ? [] : null))"
    >
      <template #option="scope">
        <q-item v-bind="scope.itemProps">
          <q-item-section avatar>
            <qd-column-type-icon :type="scope.opt.type" />
          </q-item-section>
          <q-item-section>
            <q-item-label>{{ scope.opt.label }}</q-item-label>
          </q-item-section>
        </q-item>
      </template>
    </q-select>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Dataset } from '../../../types/domain'
import type { ColumnKind } from '../../../types/viz'
import { columnMatchesKind } from '../../../viz/shared/params'
import QdColumnTypeIcon from '../../common/QdColumnTypeIcon.vue'
import { DND_COLUMN } from './dnd'

const props = withDefaults(
  defineProps<{
    modelValue: string[] | string | null | undefined
    dataset: Dataset | null
    multiple?: boolean
    kind?: ColumnKind
    label?: string
    clearable?: boolean
    error?: boolean
    testid?: string
  }>(),
  { multiple: false, kind: 'groupby', clearable: true, error: false, testid: 'qd-column-select' },
)
const emit = defineEmits<{ 'update:modelValue': [string[] | string | null] }>()

const needle = ref('')
const dropActive = ref(false)

const options = computed(() =>
  (props.dataset?.columns ?? [])
    .filter((c) => columnMatchesKind(c, props.kind))
    .map((c) => ({
      value: c.column_name,
      label: c.verbose_name ?? c.column_name,
      type: c.type_generic,
    })),
)
const filteredOptions = computed(() =>
  needle.value
    ? options.value.filter((o) => o.label.toLowerCase().includes(needle.value))
    : options.value,
)

function onFilter(val: string, update: (fn: () => void) => void): void {
  update(() => (needle.value = val.toLowerCase()))
}

function onDragOver(e: DragEvent): void {
  if (e.dataTransfer?.types.includes(DND_COLUMN)) {
    e.preventDefault()
    dropActive.value = true
  }
}

function onDrop(e: DragEvent): void {
  dropActive.value = false
  const name = e.dataTransfer?.getData(DND_COLUMN)
  if (!name || !options.value.some((o) => o.value === name)) return
  e.preventDefault()
  if (props.multiple) {
    const current = Array.isArray(props.modelValue) ? props.modelValue : []
    if (!current.includes(name)) emit('update:modelValue', [...current, name])
  } else {
    emit('update:modelValue', name)
  }
}
</script>
