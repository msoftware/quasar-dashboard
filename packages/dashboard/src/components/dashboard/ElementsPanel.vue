<template>
  <div class="qd-elements-panel column no-wrap" data-testid="qd-elements-panel">
    <div class="text-subtitle2 q-px-md q-pt-sm">{{ t('qd.dashboard.elements.title') }}</div>
    <q-tabs
      v-model="tab"
      dense
      no-caps
      align="justify"
      active-color="primary"
      indicator-color="primary"
    >
      <q-tab
        name="charts"
        :label="t('qd.dashboard.elements.charts')"
        data-testid="qd-elements-tab-charts"
      />
      <q-tab
        name="layout"
        :label="t('qd.dashboard.elements.layout')"
        data-testid="qd-elements-tab-layout"
      />
    </q-tabs>
    <q-separator />
    <template v-if="tab === 'charts'">
      <div class="q-pa-sm">
        <q-input
          v-model="search"
          dense
          outlined
          clearable
          debounce="300"
          :placeholder="t('qd.dashboard.elements.searchPlaceholder')"
          :aria-label="t('qd.dashboard.elements.searchPlaceholder')"
          data-testid="qd-elements-search"
        >
          <template #prepend><q-icon name="search" /></template>
        </q-input>
        <div class="text-caption qd-muted q-mt-xs">{{ t('qd.dashboard.elements.dragHint') }}</div>
      </div>
      <q-list class="col qd-elements-panel__list" role="none" separator dense>
        <q-item
          v-for="chart in charts.list"
          :key="chart.id"
          clickable
          draggable="true"
          :data-testid="`qd-element-chart-${chart.id}`"
          @click="emit('add-chart', chart.id)"
          @dragstart="onDragStart($event, { type: 'chart', chartId: chart.id })"
        >
          <q-item-section avatar>
            <q-icon :name="vizIcon(chart.viz_type)" color="primary" />
          </q-item-section>
          <q-item-section>
            <q-item-label lines="2">{{ chart.slice_name }}</q-item-label>
            <q-item-label v-if="usedChartIds.has(chart.id)" caption>{{
              t('qd.dashboard.elements.alreadyAdded')
            }}</q-item-label>
          </q-item-section>
          <q-item-section side>
            <q-icon name="add" />
          </q-item-section>
        </q-item>
        <q-item v-if="!charts.loading && charts.list.length === 0">
          <q-item-section class="qd-muted">{{
            t('qd.dashboard.elements.noCharts')
          }}</q-item-section>
        </q-item>
      </q-list>
    </template>
    <q-list v-else role="none" padding>
      <q-item
        clickable
        draggable="true"
        data-testid="qd-element-markdown"
        @click="emit('add-markdown')"
        @dragstart="onDragStart($event, { type: 'markdown' })"
      >
        <q-item-section avatar><q-icon name="notes" color="primary" /></q-item-section>
        <q-item-section>
          <q-item-label>{{ t('qd.dashboard.elements.markdown') }}</q-item-label>
          <q-item-label caption>{{ t('qd.dashboard.elements.dragHint') }}</q-item-label>
        </q-item-section>
        <q-item-section side><q-icon name="add" /></q-item-section>
      </q-item>
    </q-list>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useChartStore } from '../../stores/charts'
import type { Id } from '../../types/domain'
import { getVizPlugin } from '../../viz/registry'
import { DND_DASHBOARD_ELEMENT, useDashboardView } from './context'

export type DashboardElement = { type: 'chart'; chartId: Id } | { type: 'markdown' }

const emit = defineEmits<{ 'add-chart': [Id]; 'add-markdown': [] }>()
const { t } = useI18n()
const charts = useChartStore()
const store = useDashboardView()

const tab = ref<'charts' | 'layout'>('charts')
const search = ref<string | null>('')
const usedChartIds = computed(() => new Set(store.chartItems.map((i) => i.chartId)))
const vizIcon = (type: string) => getVizPlugin(type)?.icon ?? 'insert_chart'

function load(): void {
  const term = (search.value ?? '').trim()
  void charts
    .fetchList({
      ...(term && { filters: [{ col: 'slice_name', opr: 'ct', value: term }] }),
      order_column: 'slice_name',
      order_direction: 'asc',
      page_size: 100,
    })
    .catch(() => undefined)
}

function onDragStart(e: DragEvent, element: DashboardElement): void {
  e.dataTransfer?.setData(DND_DASHBOARD_ELEMENT, JSON.stringify(element))
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
}

watch(search, load)
onMounted(load)
</script>

<style lang="scss">
.qd-elements-panel {
  height: 100%;
  min-height: 0;
  &__list {
    overflow-y: auto;
    min-height: 0;
  }
  .q-item[draggable='true'] {
    cursor: grab;
  }
}
</style>
