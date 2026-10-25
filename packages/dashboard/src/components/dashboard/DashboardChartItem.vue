<template>
  <q-card
    ref="root"
    flat
    bordered
    class="qd-dashboard-item qd-dashboard-item--chart column no-wrap"
    :data-testid="`qd-item-${item.id}`"
    role="figure"
    :aria-label="ariaLabel"
  >
    <div class="qd-dashboard-item__header row items-center no-wrap q-px-sm">
      <q-icon
        v-if="store.editMode"
        name="drag_indicator"
        class="qd-drag-handle q-mr-xs"
        size="20px"
        :aria-label="t('qd.common.dragHandle')"
        data-testid="qd-drag-handle"
      />
      <!-- the tile header is the chart title: "Show title" off leaves it empty -->
      <div class="col ellipsis text-subtitle2 qd-dashboard-item__title" :title="title">
        <template v-if="params?.show_title !== false">{{ title }}</template>
      </div>
      <filter-indicator v-if="chart" :state="filterState" class="q-mr-xs" />
      <q-btn
        flat
        round
        dense
        size="sm"
        icon="more_vert"
        class="qd-no-drag"
        :aria-label="t('qd.dashboard.item.menu')"
        data-testid="qd-item-menu"
      >
        <q-menu auto-close>
          <q-list dense style="min-width: 220px" role="menu">
            <template v-if="chart">
              <q-item clickable data-testid="qd-item-reload" @click="reload">
                <q-item-section avatar><q-icon name="refresh" /></q-item-section>
                <q-item-section>{{ t('qd.dashboard.item.reload') }}</q-item-section>
              </q-item>
              <q-item clickable data-testid="qd-item-csv" @click="exportCsv">
                <q-item-section avatar><q-icon name="download" /></q-item-section>
                <q-item-section>{{ t('qd.dashboard.item.exportCsv') }}</q-item-section>
              </q-item>
              <q-item clickable data-testid="qd-item-view-data" @click="dataDialog = true">
                <q-item-section avatar><q-icon name="table_rows" /></q-item-section>
                <q-item-section>{{ t('qd.dashboard.item.viewData') }}</q-item-section>
              </q-item>
              <q-item
                clickable
                data-testid="qd-item-open-builder"
                @click="emit('open-chart', chart.id)"
              >
                <q-item-section avatar><q-icon name="open_in_new" /></q-item-section>
                <q-item-section>{{ t('qd.dashboard.item.openInBuilder') }}</q-item-section>
              </q-item>
              <q-item clickable data-testid="qd-item-fullscreen" @click="fullscreen = true">
                <q-item-section avatar><q-icon name="fullscreen" /></q-item-section>
                <q-item-section>{{ t('qd.dashboard.item.fullscreen') }}</q-item-section>
              </q-item>
              <!-- host extension (QdDashboard slot "item-menu") -->
              <template v-if="$slots.menu">
                <q-separator />
                <slot name="menu" :item="item" :chart="chart" :edit-mode="store.editMode" />
              </template>
            </template>
            <template v-if="store.editMode">
              <q-separator v-if="chart" />
              <q-item
                v-if="chart"
                clickable
                data-testid="qd-item-override-title"
                @click="overrideTitle"
              >
                <q-item-section avatar><q-icon name="title" /></q-item-section>
                <q-item-section>{{ t('qd.dashboard.item.overrideTitle') }}</q-item-section>
              </q-item>
              <q-item clickable data-testid="qd-item-remove" @click="store.removeItem(item.id)">
                <q-item-section avatar><q-icon name="delete" color="negative" /></q-item-section>
                <q-item-section>{{ t('qd.dashboard.item.remove') }}</q-item-section>
              </q-item>
            </template>
          </q-list>
        </q-menu>
      </q-btn>
    </div>

    <div class="col qd-dashboard-item__body q-px-sm q-pb-sm">
      <qd-empty-state
        v-if="state.status === 'missing'"
        icon="link_off"
        :title="t('qd.dashboard.chartNotFound')"
        :hint="t('qd.dashboard.chartNotFoundHint')"
        :action-label="store.editMode ? t('qd.dashboard.item.remove') : undefined"
        action-icon="delete"
        testid="qd-chart-missing"
        @action="store.removeItem(item.id)"
      />
      <div
        v-else-if="state.status === 'blocked'"
        class="flex flex-center full-height text-center text-body2 q-pa-md"
        role="status"
        data-testid="qd-required-filter"
      >
        <div>
          <q-icon name="filter_alt" size="28px" color="primary" />
          <div>
            {{
              t('qd.filters.requiredHint', {
                names: filterState.missingRequired.map((f) => f.name).join(', '),
              })
            }}
          </div>
        </div>
      </div>
      <qd-chart-renderer
        v-else-if="chart"
        :params="params"
        :results="state.results"
        :status="rendererStatus"
        :error="state.error"
        :dataset="store.datasetOf(chart)"
        :extra="filterState.extra"
        :title="title"
        :show-title="false"
        @retry="reload"
      />
    </div>

    <chart-data-dialog v-model="dataDialog" :title="title" :result="state.results[0] ?? null" />
    <q-dialog v-model="fullscreen" maximized>
      <q-card class="column no-wrap" data-testid="qd-item-fullscreen-dialog">
        <q-card-section class="row items-center q-py-sm">
          <div class="text-h6 col ellipsis">{{ title }}</div>
          <q-btn
            v-close-popup
            flat
            round
            icon="close"
            :aria-label="t('qd.common.exitFullscreen')"
          />
        </q-card-section>
        <q-card-section class="col">
          <qd-chart-renderer
            v-if="chart"
            :params="params"
            :results="state.results"
            :status="rendererStatus"
            :error="state.error"
            :extra="filterState.extra"
            :show-title="false"
            @retry="reload"
          />
        </q-card-section>
      </q-card>
    </q-dialog>
  </q-card>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type ComponentPublicInstance } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { useCsvExport } from '../../composables/useCsvExport'
import type { ChartDashboardItem, ChartItemMenuSlotProps, Id } from '../../types/domain'
import type { ChartParams } from '../../types/viz'
import { getVizPlugin } from '../../viz/registry'
import QdEmptyState from '../common/QdEmptyState.vue'
import { errorMessage } from '../common/error-message'
import QdChartRenderer, { type RendererStatus } from '../explore/QdChartRenderer.vue'
import FilterIndicator from '../filters/FilterIndicator.vue'
import ChartDataDialog from './ChartDataDialog.vue'
import { useDashboardView } from './context'

const props = defineProps<{ item: ChartDashboardItem }>()
defineSlots<{ menu?: (props: ChartItemMenuSlotProps) => unknown }>()
const emit = defineEmits<{ 'open-chart': [Id] }>()
const { t } = useI18n()
const $q = useQuasar()
const store = useDashboardView()
const csv = useCsvExport()

const root = ref<ComponentPublicInstance | null>(null)
const dataDialog = ref(false)
const fullscreen = ref(false)

const chart = computed(() => store.chartOf(props.item.id))
const state = computed(() => store.itemState(props.item.id))
const filterState = computed(() => store.filterStateOf(props.item.id))
const params = computed<ChartParams | null>(() =>
  chart.value ? store.effectiveParams(chart.value) : null,
)
const title = computed(() => props.item.titleOverride ?? chart.value?.slice_name ?? '')
const rendererStatus = computed<RendererStatus>(() => {
  switch (state.value.status) {
    case 'success':
      return 'success'
    case 'error':
      return 'error'
    default:
      return 'loading'
  }
})
const ariaLabel = computed(() => {
  const plugin = getVizPlugin(chart.value?.viz_type)
  return t('qd.a11y.chart', { type: plugin ? t(`qd.${plugin.labelKey}`) : '', name: title.value })
})

function reload(): void {
  void store.refreshChart(props.item.id, { force: true })
}

async function exportCsv(): Promise<void> {
  const context = store.queryContextFor(props.item.id)
  const plugin = getVizPlugin(chart.value?.viz_type)
  if (!context || !chart.value) return
  try {
    await csv.exportCsv(context, title.value, { queryIndex: plugin?.csvQueryIndex ?? 0 })
  } catch (e) {
    $q.notify({ type: 'negative', message: errorMessage(e, t) })
  }
}

function overrideTitle(): void {
  $q.dialog({
    title: t('qd.dashboard.item.overrideTitle'),
    prompt: {
      model: props.item.titleOverride ?? '',
      type: 'text',
      label: t('qd.dashboard.item.titleOverrideLabel'),
      isValid: () => true,
    },
    cancel: { flat: true, noCaps: true, label: t('qd.common.cancel') },
    ok: {
      unelevated: true,
      noCaps: true,
      label: t('qd.common.ok'),
      'data-testid': 'qd-confirm-ok',
    },
  }).onOk((value: string) => store.updateItem(props.item.id, { titleOverride: value }))
}

/** Lazy loading: query only once the item is (nearly) visible (FR-DB-5). */
let observer: IntersectionObserver | null = null
onMounted(() => {
  const el = root.value?.$el as HTMLElement | undefined
  if (!el || typeof IntersectionObserver === 'undefined') {
    void store.requestChart(props.item.id)
    return
  }
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        void store.requestChart(props.item.id)
        observer?.disconnect()
        observer = null
      }
    },
    { rootMargin: '200px' },
  )
  observer.observe(el)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<style lang="scss">
.qd-dashboard-item {
  height: 100%;
  overflow: hidden;
  &__header {
    min-height: 36px;
  }
  &__body {
    position: relative;
    min-height: 0;
  }
  .qd-drag-handle {
    cursor: move;
    opacity: 0.7;
  }
}
</style>
