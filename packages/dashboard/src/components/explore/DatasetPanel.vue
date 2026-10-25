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
        hide-selected
        fill-input
        input-debounce="300"
        :options="options"
        :loading="searching"
        :label="t('qd.explore.chooseDataset')"
        data-testid="qd-dataset-select"
        @focus="selectText"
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
        <!-- entries are buttons (menu "add to …"): a labelled group instead of a list -->
        <q-list dense role="group" :aria-label="t('qd.explore.datasetPanel.metrics')">
          <q-item
            v-for="m in metrics"
            :key="`m-${m.id}`"
            draggable="true"
            clickable
            class="qd-dataset-panel__item"
            :title="`${m.expression} – ${t('qd.explore.datasetPanel.dragHint')}`"
            data-testid="qd-panel-metric"
            @dragstart="setMetricDrag($event, m)"
          >
            <q-menu anchor="bottom left" self="top left">
              <q-list dense style="min-width: 200px">
                <q-item
                  v-for="target in targetsFor({ metric: m.metric_name })"
                  :key="target.name"
                  v-close-popup
                  clickable
                  data-testid="qd-panel-add"
                  @click="emit('add', target, { metric: m.metric_name })"
                >
                  <q-item-section>{{
                    t('qd.explore.datasetPanel.addTo', { control: t(`qd.${target.labelKey}`) })
                  }}</q-item-section>
                </q-item>
                <q-item v-if="targetsFor({ metric: m.metric_name }).length === 0" disable>
                  <q-item-section>{{ t('qd.explore.datasetPanel.noTarget') }}</q-item-section>
                </q-item>
              </q-list>
            </q-menu>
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
        <q-list dense role="group" :aria-label="t('qd.explore.datasetPanel.columns')">
          <q-item
            v-for="c in columns"
            :key="`c-${c.id}`"
            draggable="true"
            clickable
            class="qd-dataset-panel__item"
            :title="`${c.type} – ${t('qd.explore.datasetPanel.dragHint')}`"
            data-testid="qd-panel-column"
            @dragstart="setColumnDrag($event, c)"
          >
            <q-menu anchor="bottom left" self="top left">
              <q-list dense style="min-width: 200px">
                <q-item
                  v-for="target in targetsFor({ column: c })"
                  :key="target.name"
                  v-close-popup
                  clickable
                  data-testid="qd-panel-add"
                  @click="emit('add', target, { column: c })"
                >
                  <q-item-section>{{
                    t('qd.explore.datasetPanel.addTo', { control: t(`qd.${target.labelKey}`) })
                  }}</q-item-section>
                </q-item>
                <q-item v-if="targetsFor({ column: c }).length === 0" disable>
                  <q-item-section>{{ t('qd.explore.datasetPanel.noTarget') }}</q-item-section>
                </q-item>
              </q-list>
            </q-menu>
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
import type { ChartParams, ControlConfig } from '../../types/viz'
import { getVizPlugin } from '../../viz/registry'
import { panelTargets, type PanelEntry } from '../../viz/shared/params'
import QdColumnTypeIcon from '../common/QdColumnTypeIcon.vue'
import { setColumnDrag, setMetricDrag } from './controls/dnd'

const props = defineProps<{
  datasetId: Id | null
  dataset: Dataset | null
  /** Current form state: the entries' menus offer the matching data controls. */
  params?: ChartParams | null
}>()
const emit = defineEmits<{
  'change-dataset': [Id]
  /** Keyboard/click alternative to drag & drop: add the entry to a control. */
  add: [ControlConfig, PanelEntry]
}>()
const { t } = useI18n()
const api = useDashboardApi()

const targetsFor = (entry: PanelEntry): ControlConfig[] =>
  props.params
    ? panelTargets(getVizPlugin(props.params.viz_type), props.params, props.dataset, entry)
    : []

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

/**
 * The input shows the current dataset's name (fill-input); typing replaces it instead of being
 * appended to it, and opening the list with that name still offers all datasets.
 */
function selectText(e: Event): void {
  const input = e.target
  if (input instanceof HTMLInputElement) input.select()
}

function onFilter(val: string, update: (fn: () => void) => void): void {
  const term = val.trim() === props.dataset?.table_name ? '' : val.trim()
  void load(term).then(() => update(() => undefined))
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
  &__item.q-item {
    cursor: grab;
    user-select: none;
  }
}
</style>
