<template>
  <div class="qd-adhoc-filters" data-testid="qd-adhoc-filters">
    <div class="row items-center q-gutter-xs">
      <q-chip
        v-for="(f, index) in modelValue"
        :key="`${index}-${f.col}-${f.op}`"
        removable
        dense
        color="primary"
        text-color="white"
        class="qd-adhoc-filters__chip"
        :title="describe(f)"
        data-testid="qd-filter-chip"
        :remove-aria-label="t('qd.common.remove')"
        @remove="remove(index)"
      >
        <button type="button" class="qd-chip-button ellipsis" @click="edit(index)">
          {{ describe(f) }}
        </button>
      </q-chip>
      <span v-if="modelValue.length === 0" class="qd-adhoc-filters__empty text-caption">
        {{ t('qd.explore.filter.empty') }}
      </span>
      <q-btn
        flat
        dense
        no-caps
        color="primary"
        icon="add"
        :label="t('qd.explore.filter.add')"
        :disable="!dataset"
        data-testid="qd-filter-add"
        @click="add"
      />
    </div>
    <filter-editor-dialog v-model="dialog" :dataset="dataset" :initial="editing" @save="onSave" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { OPERATOR_KEYS } from '../../../i18n'
import type { Dataset } from '../../../types/domain'
import type { QueryFilter } from '../../../types/query'
import { NO_VALUE_OPERATORS } from '../../../viz/shared/operators'
import FilterEditorDialog from './FilterEditorDialog.vue'

const props = defineProps<{ modelValue: QueryFilter[]; dataset: Dataset | null }>()
const emit = defineEmits<{ 'update:modelValue': [QueryFilter[]] }>()
const { t } = useI18n()

const dialog = ref(false)
const editing = ref<QueryFilter | null>(null)
const editingIndex = ref<number | null>(null)

function describe(f: QueryFilter): string {
  const opLabel = t(`qd.operators.${OPERATOR_KEYS[f.op]}`)
  if (NO_VALUE_OPERATORS.includes(f.op)) return `${f.col} ${opLabel}`
  const val = Array.isArray(f.val) ? f.val.join(', ') : String(f.val ?? '')
  return `${f.col} ${opLabel} ${val}`
}

function add(): void {
  editing.value = null
  editingIndex.value = null
  dialog.value = true
}

function edit(index: number): void {
  editing.value = props.modelValue[index] ?? null
  editingIndex.value = index
  dialog.value = true
}

function remove(index: number): void {
  emit(
    'update:modelValue',
    props.modelValue.filter((_, i) => i !== index),
  )
}

function onSave(f: QueryFilter): void {
  const next = [...props.modelValue]
  if (editingIndex.value === null) next.push(f)
  else next[editingIndex.value] = f
  emit('update:modelValue', next)
}
</script>

<style lang="scss">
.qd-adhoc-filters {
  &__chip {
    max-width: 100%;
    .q-chip__content {
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }
  &__empty {
    opacity: 0.7;
  }
}
</style>
