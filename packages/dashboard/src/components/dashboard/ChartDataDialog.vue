<template>
  <q-dialog :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)">
    <q-card class="qd-chart-data-dialog" data-testid="qd-chart-data-dialog">
      <q-card-section class="row items-center q-py-sm">
        <div class="text-h6 col ellipsis">
          {{ t('qd.dashboard.viewDataTitle', { name: title }) }}
        </div>
        <q-btn v-close-popup flat round icon="close" :aria-label="t('qd.common.close')" />
      </q-card-section>
      <q-separator />
      <q-card-section>
        <qd-result-table :result="result" max-height="70vh" />
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { QueryResult } from '../../types/query'
import QdResultTable from '../common/QdResultTable.vue'

/** Tabular alternative to the chart (a11y, FR-DB-5 "Daten anzeigen"). */
defineProps<{ modelValue: boolean; title: string; result: QueryResult | null }>()
const emit = defineEmits<{ 'update:modelValue': [boolean] }>()
const { t } = useI18n()
</script>

<style lang="scss">
.qd-chart-data-dialog {
  width: 900px;
  max-width: 95vw;
}
</style>
