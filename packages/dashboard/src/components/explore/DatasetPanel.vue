<template>
  <div class="qd-dataset-panel column no-wrap" data-testid="qd-dataset-panel">
    <div class="q-pa-sm">
      <q-select
        :model-value="datasetId"
        dense
        outlined
        options-dense
        emit-value
        map-options
        use-input
        input-debounce="300"
        :options="options"
        :loading="searching"
        :label="t('qd.explore.chooseDataset')"
        data-testid="qd-dataset-select"
        @filter="onFilter"
        @update:model-value="(id: Id) => emit('change-dataset', id)"
      />
    </div>
    <template v-if="dataset">
      <div class="q-px-sm q-pb-sm">
        <q-input
          v-model="search"
          dense
          outlined
          clearable
          :placeholder="t('qd.explore.datasetPanel.searchPlaceholder')"
          :aria-label="t('qd.explore.datasetPanel.searchPlaceholder')"
          data-testid="qd-dataset-panel-search"
        >
          <template #prepend><q-icon name="search" /></template>
        </q-input>
      </div>
      <div class="col qd-dataset-panel__lists">
        <!-- headers sit outside the lists: a list may only own list items -->
        <q-item-label header class="row items-center">
          {{ t('qd.explore.datasetPanel.metrics') }}
          <q-space />
          <q-badge outline color="primary" :label="metrics.length" />
        </q-item-label>
        <q-list dense>
          <q-item
            v-for="m in metrics"
            :key="`m-${m.id}`"
            draggable="true"
            class="qd-dataset-panel__item"
            :title="`${m.expression} – ${t('qd.explore.datasetPanel.dragHint')}`"
            data-testid="qd-panel-metric"
            @dragstart="setMetricDrag($event, m)"
          >
            <q-item-section avatar
              ><q-icon name="functions" color="primary" size="18px"
            /></q-item-section>
            <q-item-section>{{ m.verbose_name ?? m.metric_name }}</q-item-section>
          </q-item>
        </q-list>
        <q-item-label header class="row items-center">
          {{ t('qd.explore.datasetPanel.columns') }}
          <q-space />
          <q-badge outline color="primary" :label="columns.length" />
        </q-item-label>
        <q-list dense>
          <q-item
            v-for="c in columns"
            :key="`c-${c.id}`"
            draggable="true"
            class="qd-dataset-panel__item"
            :title="`${c.type} – ${t('qd.explore.datasetPanel.dragHint')}`"
            data-testid="qd-panel-column"
            @dragstart="setColumnDrag($event, c)"
          >
            <q-item-section avatar><qd-column-type-icon :type="c.type_generic" /></q-item-section>
            <q-item-section>{{ c.verbose_name ?? c.column_name }}</q-item-section>
          </q-item>
        </q-list>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDashboardApi } from '../../composables/useDashboardApi'
import type { Dataset, DatasetListItem, Id } from '../../types/domain'
import QdColumnTypeIcon from '../common/QdColumnTypeIcon.vue'
import { setColumnDrag, setMetricDrag } from './controls/dnd'

const props = defineProps<{ datasetId: Id | null; dataset: Dataset | null }>()
const emit = defineEmits<{ 'change-dataset': [Id] }>()
const { t } = useI18n()
const api = useDashboardApi()

const search = ref<string | null>('')
const found = shallowRef<DatasetListItem[]>([])
const searching = ref(false)

const options = computed(() => {
  const list = found.value.map((d) => ({ value: d.id, label: d.table_name }))
  if (props.dataset && !list.some((o) => o.value === props.dataset?.id)) {
    list.unshift({ value: props.dataset.id, label: props.dataset.table_name })
  }
  return list
})
const needle = computed(() => (search.value ?? '').trim().toLowerCase())
const matches = (...texts: Array<string | null>) =>
  !needle.value || texts.some((s) => s?.toLowerCase().includes(needle.value))
const columns = computed(() =>
  (props.dataset?.columns ?? []).filter((c) => matches(c.column_name, c.verbose_name)),
)
const metrics = computed(() =>
  (props.dataset?.metrics ?? []).filter((m) => matches(m.metric_name, m.verbose_name)),
)

/** Server side search (FR-EX-1). */
async function load(term: string): Promise<void> {
  searching.value = true
  try {
    const res = await api.datasets.list({
      ...(term && { filters: [{ col: 'table_name', opr: 'ct', value: term }] }),
      order_column: 'table_name',
      order_direction: 'asc',
      page_size: 50,
    })
    found.value = res.result
  } catch {
    found.value = []
  } finally {
    searching.value = false
  }
}

function onFilter(val: string, update: (fn: () => void) => void): void {
  void load(val.trim()).then(() => update(() => undefined))
}

watch(
  () => props.datasetId,
  () => (search.value = ''),
)
void load('')
</script>

<style lang="scss">
.qd-dataset-panel {
  height: 100%;
  min-height: 0;
  &__lists {
    overflow-y: auto;
    min-height: 0;
  }
  &__item {
    cursor: grab;
    user-select: none;
  }
}
</style>
