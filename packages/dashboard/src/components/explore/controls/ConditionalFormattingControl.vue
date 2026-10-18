<template>
  <div class="qd-conditional column q-gutter-sm" data-testid="qd-conditional-formatting">
    <div
      v-for="(rule, index) in modelValue"
      :key="index"
      class="row no-wrap items-center q-gutter-xs"
    >
      <q-select
        class="col-4"
        :model-value="rule.column"
        dense
        outlined
        options-dense
        :options="columns"
        :label="t('qd.explore.conditional.column')"
        @update:model-value="(v: string) => patch(index, { column: v })"
      />
      <q-select
        class="col-2"
        :model-value="rule.operator"
        dense
        outlined
        options-dense
        :options="OPERATORS"
        :label="t('qd.explore.conditional.operator')"
        @update:model-value="(v: ConditionalOperator) => patch(index, { operator: v })"
      />
      <q-input
        class="col"
        :model-value="rule.value"
        type="number"
        dense
        outlined
        :label="t('qd.explore.conditional.value')"
        @update:model-value="(v) => patch(index, { value: Number(v) })"
      />
      <input
        type="color"
        class="qd-conditional__color"
        :value="rule.color"
        :aria-label="t('qd.explore.conditional.color')"
        @input="(e) => patch(index, { color: (e.target as HTMLInputElement).value })"
      />
      <q-btn
        flat
        round
        dense
        icon="delete"
        :aria-label="t('qd.common.remove')"
        @click="remove(index)"
      />
    </div>
    <div>
      <q-btn
        flat
        dense
        no-caps
        color="primary"
        icon="add"
        :label="t('qd.explore.conditional.add')"
        :disable="columns.length === 0"
        data-testid="qd-conditional-add"
        @click="add"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { ConditionalFormattingRule, ConditionalOperator } from '../../../types/viz'

const OPERATORS: ConditionalOperator[] = ['>', '<', '>=', '<=', '==']

const props = defineProps<{ modelValue: ConditionalFormattingRule[]; columns: string[] }>()
const emit = defineEmits<{ 'update:modelValue': [ConditionalFormattingRule[]] }>()
const { t } = useI18n()

function patch(index: number, change: Partial<ConditionalFormattingRule>): void {
  emit(
    'update:modelValue',
    props.modelValue.map((r, i) => (i === index ? { ...r, ...change } : r)),
  )
}

function add(): void {
  emit('update:modelValue', [
    ...props.modelValue,
    { column: props.columns[0] ?? '', operator: '>', value: 0, color: '#c8e6c9' },
  ])
}

function remove(index: number): void {
  emit(
    'update:modelValue',
    props.modelValue.filter((_, i) => i !== index),
  )
}
</script>

<style lang="scss">
.qd-conditional__color {
  width: 36px;
  height: 36px;
  padding: 2px;
  border: 1px solid rgba(0, 0, 0, 0.24);
  border-radius: 4px;
  background: transparent;
  cursor: pointer;
}
</style>
