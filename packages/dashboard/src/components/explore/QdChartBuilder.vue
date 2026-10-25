<template>
  <div ref="root" class="qd-chart-builder column no-wrap" data-testid="qd-chart-builder">
    <!-- header -->
    <div class="qd-chart-builder__header row items-center q-gutter-sm q-pb-sm">
      <q-input
        v-model="store.sliceName"
        dense
        borderless
        class="col qd-chart-builder__name text-h6"
        :placeholder="t('qd.explore.untitled')"
        :aria-label="t('qd.explore.save.name')"
        data-testid="qd-chart-name"
      />
      <!-- host extension: own buttons in the header -->
      <slot
        name="header-actions"
        :chart="store.chart"
        :params="store.params"
        :dirty="store.dirty"
      />
      <q-btn
        outline
        no-caps
        color="primary"
        icon="download"
        :label="t('qd.common.exportCsv')"
        :disable="!store.canRun"
        :loading="csv.exporting.value"
        data-testid="qd-export-csv"
        @click="exportCsv"
      />
      <q-btn
        unelevated
        no-caps
        color="primary"
        icon="save"
        :label="t('qd.common.save')"
        :disable="!store.datasetId"
        data-testid="qd-save"
        @click="saveDialog = true"
      />
    </div>

    <!-- body: 3 panes (≥ md) or tabs (< md) -->
    <q-splitter
      v-if="wide"
      v-model="leftWidth"
      class="col qd-chart-builder__splitter"
      :limits="[14, 35]"
      separator-class="qd-chart-builder__separator"
    >
      <template #before>
        <dataset-panel
          :dataset-id="store.datasetId"
          :dataset="store.dataset"
          :params="store.params"
          @change-dataset="changeDataset"
          @add="addPanelEntry"
        />
      </template>
      <template #after>
        <q-splitter
          v-model="middleWidth"
          :limits="[25, 60]"
          class="full-height"
          separator-class="qd-chart-builder__separator"
        >
          <template #before>
            <div class="column no-wrap full-height">
              <div class="q-pa-sm">
                <viz-gallery
                  :model-value="store.params.viz_type"
                  @update:model-value="store.changeVizType"
                />
              </div>
              <q-separator />
              <control-panel
                v-if="store.plugin"
                class="col"
                :plugin="store.plugin"
                :params="store.params"
                :dataset="store.dataset"
                :errors-by-control="store.errorsByControl"
                @update="store.setControl"
              />
            </div>
          </template>
          <template #after>
            <div class="full-height column no-wrap">
              <explore-preview />
            </div>
          </template>
        </q-splitter>
      </template>
    </q-splitter>

    <div v-else class="col column no-wrap">
      <q-tabs
        v-model="mobileTab"
        dense
        no-caps
        align="justify"
        active-color="primary"
        indicator-color="primary"
      >
        <q-tab name="dataset" :label="t('qd.explore.panes.dataset')" />
        <q-tab name="controls" :label="t('qd.explore.panes.controls')" />
        <q-tab name="preview" :label="t('qd.explore.panes.preview')" data-testid="qd-tab-preview" />
      </q-tabs>
      <q-separator />
      <div class="col qd-chart-builder__mobile">
        <dataset-panel
          v-show="mobileTab === 'dataset'"
          :dataset-id="store.datasetId"
          :dataset="store.dataset"
          :params="store.params"
          @change-dataset="changeDataset"
          @add="addPanelEntry"
        />
        <div v-show="mobileTab === 'controls'" class="column no-wrap full-height">
          <div class="q-pa-sm">
            <viz-gallery
              :model-value="store.params.viz_type"
              @update:model-value="store.changeVizType"
            />
          </div>
          <control-panel
            v-if="store.plugin"
            class="col"
            :plugin="store.plugin"
            :params="store.params"
            :dataset="store.dataset"
            :errors-by-control="store.errorsByControl"
            @update="store.setControl"
          />
        </div>
        <div v-show="mobileTab === 'preview'" class="column no-wrap full-height">
          <explore-preview />
        </div>
      </div>
    </div>

    <save-chart-dialog
      v-model="saveDialog"
      :initial-name="store.sliceName"
      :initial-description="store.chart?.description ?? null"
      :can-overwrite="store.chart !== null"
      :saving="saving"
      @save="save"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { useCsvExport } from '../../composables/useCsvExport'
import { useDirtyGuard } from '../../composables/useDirtyGuard'
import { useDashboardStore } from '../../stores/dashboards'
import { useExploreStore } from '../../stores/explore'
import type { Chart, Id } from '../../types/domain'
import type { ChartParams, ControlConfig, VizType } from '../../types/viz'
import { withPanelEntry, type PanelEntry } from '../../viz/shared/params'
import { buildQueryContext } from '../../viz/shared/query'
import { errorMessage } from '../common/error-message'
import ControlPanel from './ControlPanel.vue'
import DatasetPanel from './DatasetPanel.vue'
import ExplorePreview from './ExplorePreview.vue'
import SaveChartDialog, { type SaveChartRequest } from './SaveChartDialog.vue'
import VizGallery from './VizGallery.vue'

const props = withDefaults(
  defineProps<{ chartId?: Id | null; datasetId?: Id | null; vizType?: VizType | null }>(),
  { chartId: null, datasetId: null, vizType: null },
)
defineSlots<{
  /** Own buttons in the header (before "Export CSV"/"Save"). */
  'header-actions'?: (props: {
    chart: Chart | null
    params: ChartParams
    dirty: boolean
  }) => unknown
}>()
const emit = defineEmits<{ saved: [Chart]; 'leave-request': [] }>()
const { t } = useI18n()
const $q = useQuasar()
const store = useExploreStore()
const dashboards = useDashboardStore()
const csv = useCsvExport()
useDirtyGuard(() => store.dirty, { onLeaveRequest: () => emit('leave-request') })

const wide = computed(() => $q.screen.gt.sm)
const leftWidth = ref(20)
const middleWidth = ref(38)
const mobileTab = ref<'dataset' | 'controls' | 'preview'>('controls')
const saveDialog = ref(false)
const saving = ref(false)

async function initialize(): Promise<void> {
  try {
    const current = await store.init({
      chartId: props.chartId,
      datasetId: props.datasetId,
      ...(props.vizType && { vizType: props.vizType }),
    })
    if (current && store.canRun && props.chartId) await store.run()
  } catch (e) {
    $q.notify({ type: 'negative', message: errorMessage(e, t) })
  }
}

function addPanelEntry(control: ControlConfig, entry: PanelEntry): void {
  store.setControl(control.name, withPanelEntry(control, store.params[control.name], entry))
}

async function changeDataset(id: Id): Promise<void> {
  const reset = await store.changeDataset(id)
  if (reset.length > 0) {
    $q.notify({
      type: 'warning',
      message: t('qd.explore.datasetChanged', {
        controls: reset.map((c) => t(`qd.explore.controls.${c}`)).join(', '),
      }),
    })
  }
}

async function save(req: SaveChartRequest): Promise<void> {
  saving.value = true
  // a dashboard created for this save is removed again if the chart cannot be saved
  let created: Id | null = null
  try {
    let dashboardId = req.dashboardId
    if (req.newDashboardTitle) {
      created = (await dashboards.create({ dashboard_title: req.newDashboardTitle })).id
      dashboardId = created
    }
    const chart = await store.save({
      asNew: req.asNew,
      sliceName: req.sliceName,
      description: req.description,
      ...(dashboardId !== null && { dashboards: [dashboardId] }),
    })
    saveDialog.value = false
    $q.notify({ type: 'positive', message: t('qd.explore.save.saved', { name: chart.slice_name }) })
    emit('saved', chart)
  } catch (e) {
    if (created !== null) await dashboards.remove(created).catch(() => undefined)
    $q.notify({
      type: 'negative',
      message: t('qd.errors.saveFailed', { message: errorMessage(e, t) }),
    })
  } finally {
    saving.value = false
  }
}

async function exportCsv(): Promise<void> {
  const plugin = store.plugin
  if (!plugin) return
  try {
    await csv.exportCsv(
      buildQueryContext(plugin, store.params),
      store.sliceName || t('qd.explore.untitled'),
      {
        queryIndex: plugin.csvQueryIndex ?? 0,
      },
    )
  } catch (e) {
    $q.notify({ type: 'negative', message: errorMessage(e, t) })
  }
}

const root = ref<HTMLElement | null>(null)

/**
 * Ctrl+Enter runs the query (FR-EX-8); captured before inputs (e.g. QSelect) handle Enter. Only
 * inside the builder (or without focus): dialogs and the host app's own inputs keep the key.
 */
function onKeydown(e: KeyboardEvent): void {
  const target = e.target instanceof Node ? e.target : null
  const inBuilder =
    !target ||
    target === document.body ||
    target === document.documentElement ||
    Boolean(root.value?.contains(target))
  if (inBuilder && (e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault()
    e.stopPropagation()
    void store.run()
  }
}

watch(() => [props.chartId, props.datasetId, props.vizType], initialize, { immediate: true })
onMounted(() => window.addEventListener('keydown', onKeydown, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown, true))
</script>

<style lang="scss">
.qd-chart-builder {
  height: 100%;
  min-height: 560px;
  &__name {
    min-width: 200px;
    input {
      font-size: 20px;
    }
  }
  &__splitter {
    border: 1px solid rgba(127, 127, 127, 0.25);
    border-radius: 4px;
    min-height: 0;
  }
  &__separator {
    background: rgba(127, 127, 127, 0.25);
  }
  &__mobile {
    position: relative;
    min-height: 0;
  }
}
</style>
