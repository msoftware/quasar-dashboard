<template>
  <div class="qd-chart-list qd-page-stack" data-testid="qd-chart-list">
    <div class="row items-center q-col-gutter-sm">
      <div class="col-12 col-md-4">
        <q-input
          v-model="search"
          dense
          outlined
          clearable
          debounce="300"
          :placeholder="t('qd.explore.list.searchPlaceholder')"
          :aria-label="t('qd.explore.list.searchPlaceholder')"
          data-testid="qd-chart-search"
        >
          <template #prepend><q-icon name="search" /></template>
        </q-input>
      </div>
      <div class="col-6 col-md-3">
        <q-select
          v-model="vizFilter"
          dense
          outlined
          clearable
          emit-value
          map-options
          options-dense
          :options="vizOptions"
          :label="t('qd.explore.list.vizFilter')"
          data-testid="qd-chart-viz-filter"
        />
      </div>
      <div class="col-6 col-md-3">
        <q-select
          v-model="datasetFilter"
          dense
          outlined
          clearable
          emit-value
          map-options
          options-dense
          :options="datasetOptions"
          :label="t('qd.explore.list.datasetFilter')"
          data-testid="qd-chart-dataset-filter"
        />
      </div>
      <div class="col-12 col-md-2 text-right">
        <q-btn
          v-if="!readonly"
          unelevated
          no-caps
          color="primary"
          icon="add"
          :label="t('qd.explore.newChart')"
          data-testid="qd-chart-new"
          @click="emit('create')"
        />
      </div>
    </div>

    <q-banner v-if="store.error" class="bg-negative text-white" rounded data-testid="qd-list-error">
      {{ errorMessage(store.error, t) }}
      <template #action>
        <q-btn flat color="white" no-caps :label="t('qd.common.retry')" @click="reload" />
      </template>
    </q-banner>

    <qd-list-skeleton v-if="store.loading && store.list.length === 0" />
    <qd-empty-state
      v-else-if="!store.loading && store.list.length === 0 && !store.error && filtered"
      icon="search_off"
      action-icon="filter_alt_off"
      :title="t('qd.explore.list.noMatch')"
      :hint="t('qd.explore.list.noMatchHint')"
      :action-label="t('qd.common.reset')"
      @action="resetFilters"
    />
    <qd-empty-state
      v-else-if="!store.loading && store.list.length === 0 && !store.error"
      icon="insert_chart"
      :title="t('qd.explore.list.empty')"
      :action-label="readonly ? undefined : t('qd.explore.list.createFirst')"
      @action="emit('create')"
    />
    <q-table
      v-else
      v-model:pagination="pagination"
      flat
      bordered
      row-key="id"
      data-testid="qd-chart-table"
      :rows="store.list"
      :columns="columns"
      :loading="store.loading"
      :rows-per-page-options="[10, 25, 50, 100]"
      :rows-per-page-label="t('qd.common.rowsPerPage')"
      :pagination-label="
        (a: number, b: number, total: number) =>
          t('qd.common.rowsOf', { count: `${a}–${b}`, total })
      "
      binary-state-sort
      @request="onRequest"
    >
      <template #body-cell-slice_name="scope">
        <q-td :props="scope">
          <span v-if="readonly" class="text-weight-medium" data-testid="qd-chart-name">
            {{ scope.row.slice_name }}
          </span>
          <a
            v-else
            href="#"
            class="qd-link text-weight-medium"
            data-testid="qd-chart-link"
            @click.prevent="emit('edit', scope.row.id)"
          >
            {{ scope.row.slice_name }}
          </a>
          <div v-if="scope.row.description" class="text-caption qd-muted ellipsis">
            {{ scope.row.description }}
          </div>
        </q-td>
      </template>
      <template #body-cell-viz_type="scope">
        <q-td :props="scope">
          <q-icon :name="vizIcon(scope.row.viz_type)" class="q-mr-xs" />
          {{ vizLabel(scope.row.viz_type) }}
        </q-td>
      </template>
      <template #body-cell-actions="scope">
        <q-td :props="scope" auto-width>
          <q-btn
            v-if="!readonly"
            flat
            round
            dense
            icon="edit"
            :aria-label="t('qd.common.edit')"
            data-testid="qd-chart-edit"
            @click="emit('edit', scope.row.id)"
          >
            <q-tooltip>{{ t('qd.common.edit') }}</q-tooltip>
          </q-btn>
          <q-btn
            v-if="!readonly"
            flat
            round
            dense
            icon="content_copy"
            :aria-label="t('qd.common.duplicate')"
            data-testid="qd-chart-duplicate"
            @click="duplicate(scope.row)"
          >
            <q-tooltip>{{ t('qd.common.duplicate') }}</q-tooltip>
          </q-btn>
          <q-btn
            flat
            round
            dense
            icon="download"
            :aria-label="t('qd.common.exportCsv')"
            data-testid="qd-chart-csv"
            @click="exportCsv(scope.row)"
          >
            <q-tooltip>{{ t('qd.common.exportCsv') }}</q-tooltip>
          </q-btn>
          <q-btn
            v-if="!readonly"
            flat
            round
            dense
            icon="delete"
            color="negative"
            :aria-label="t('qd.common.delete')"
            data-testid="qd-chart-delete"
            @click="confirmDelete(scope.row)"
          >
            <q-tooltip>{{ t('qd.common.delete') }}</q-tooltip>
          </q-btn>
          <!-- host extension: own row actions -->
          <slot name="row-actions" :chart="scope.row" />
        </q-td>
      </template>
      <template #loading>
        <qd-loading-overlay />
      </template>
    </q-table>
  </div>
</template>

<script setup lang="ts">
import QdLoadingOverlay from '../common/QdLoadingOverlay.vue'
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuasar, type QTableProps } from 'quasar'
import { useCsvExport } from '../../composables/useCsvExport'
import { useDashboardApi } from '../../composables/useDashboardApi'
import { useFormat } from '../../composables/useFormat'
import { useChartStore } from '../../stores/charts'
import type { ListFilter, ListQuery } from '../../types/api'
import type { Chart, DatasetListItem, Id } from '../../types/domain'
import type { VizType } from '../../types/viz'
import { getVizPlugin, listVizPlugins } from '../../viz/registry'
import { buildQueryContext } from '../../viz/shared/query'
import QdEmptyState from '../common/QdEmptyState.vue'
import QdListSkeleton from '../common/QdListSkeleton.vue'
import { errorMessage } from '../common/error-message'

interface Pagination {
  page: number
  rowsPerPage: number
  rowsNumber?: number
  sortBy?: string | null
  descending?: boolean
}

const props = withDefaults(
  defineProps<{
    pageSize?: number
    /**
     * For users who may not change charts: no "New chart", no edit, duplicate and delete, and the
     * name is plain text instead of a link (CSV export and the slot `row-actions` stay). Hides the
     * controls only; the backend enforces the rights.
     */
    readonly?: boolean
  }>(),
  { pageSize: 25, readonly: false },
)
defineSlots<{
  /** Own buttons per row (after the built-in actions). */
  'row-actions'?: (props: { chart: Chart }) => unknown
}>()
const emit = defineEmits<{ edit: [Id]; create: []; duplicated: [Chart]; deleted: [Id] }>()
const { t } = useI18n()
const $q = useQuasar()
const api = useDashboardApi()
const store = useChartStore()
const fmt = useFormat()
const csv = useCsvExport()

const search = ref<string | null>('')
const vizFilter = ref<VizType | null>(null)
const datasetFilter = ref<Id | null>(null)
/** Search or filters active: an empty list means "nothing found", not "no charts yet". */
const filtered = computed(() => !!search.value || !!vizFilter.value || datasetFilter.value != null)

function resetFilters(): void {
  search.value = ''
  vizFilter.value = null
  datasetFilter.value = null
}
const datasets = shallowRef<DatasetListItem[]>([])
const pagination = ref<Pagination>({
  page: 1,
  rowsPerPage: props.pageSize,
  rowsNumber: 0,
  sortBy: 'changed_on',
  descending: true,
})

const vizOptions = computed(() =>
  // registered plugins: custom viz types appear as well
  listVizPlugins().map((p) => ({ value: p.type, label: t(`qd.${p.labelKey}`) })),
)
const datasetOptions = computed(() =>
  datasets.value.map((d) => ({ value: d.id, label: d.table_name })),
)
const datasetName = (id: Id) => datasets.value.find((d) => d.id === id)?.table_name ?? `#${id}`
const vizIcon = (type: string) => getVizPlugin(type)?.icon ?? 'insert_chart'
/** Name of a viz type (unknown types – e.g. a plugin not registered in this app – show the raw type). */
function vizLabel(type: string): string {
  const plugin = getVizPlugin(type)
  return plugin ? t(`qd.${plugin.labelKey}`) : type
}

const columns = computed<QTableProps['columns']>(() => [
  {
    name: 'slice_name',
    label: t('qd.common.name'),
    field: 'slice_name',
    align: 'left',
    sortable: true,
  },
  {
    name: 'viz_type',
    label: t('qd.explore.list.vizFilter'),
    field: 'viz_type',
    align: 'left',
    sortable: true,
  },
  {
    name: 'datasource_id',
    label: t('qd.common.dataset'),
    field: (c: Chart) => datasetName(c.datasource_id),
    align: 'left',
    sortable: true,
  },
  {
    name: 'dashboards',
    label: t('qd.dashboard.title'),
    field: (c: Chart) => c.dashboards.length,
    align: 'right',
  },
  {
    name: 'changed_on',
    label: t('qd.common.changedOn'),
    field: 'changed_on',
    align: 'left',
    sortable: true,
    format: (v: string) => fmt.date(v, '%Y-%m-%d %H:%M'),
  },
  { name: 'actions', label: t('qd.common.actions'), field: 'id', align: 'right' },
])

function buildQuery(p: Pagination): ListQuery {
  const filters: ListFilter[] = []
  const term = (search.value ?? '').trim()
  if (term) filters.push({ col: 'slice_name', opr: 'ct', value: term })
  if (vizFilter.value) filters.push({ col: 'viz_type', opr: 'eq', value: vizFilter.value })
  if (datasetFilter.value !== null)
    filters.push({ col: 'datasource_id', opr: 'eq', value: datasetFilter.value })
  return {
    ...(filters.length > 0 && { filters }),
    order_column: p.sortBy ?? 'changed_on',
    order_direction: p.descending ? 'desc' : 'asc',
    page: p.page - 1,
    page_size: p.rowsPerPage,
  }
}

async function load(p: Pagination): Promise<void> {
  try {
    await store.fetchList(buildQuery(p))
    pagination.value = { ...p, rowsNumber: store.count }
  } catch {
    // shown via store.error
  }
}

const onRequest = (req: { pagination: Pagination }) => void load(req.pagination)
const reload = () => void load(pagination.value)

async function duplicate(chart: Chart): Promise<void> {
  try {
    const copy = await store.duplicate(chart.id, t('qd.common.copyOf', { name: chart.slice_name }))
    $q.notify({
      type: 'positive',
      message: t('qd.explore.list.duplicated', { name: copy.slice_name }),
    })
    emit('duplicated', copy)
    reload()
  } catch (e) {
    $q.notify({
      type: 'negative',
      message: t('qd.errors.saveFailed', { message: errorMessage(e, t) }),
    })
  }
}

function confirmDelete(chart: Chart): void {
  $q.dialog({
    title: t('qd.explore.list.deleteTitle'),
    message: t('qd.explore.list.deleteConfirm', { name: chart.slice_name }),
    cancel: {
      flat: true,
      noCaps: true,
      label: t('qd.common.cancel'),
      'data-testid': 'qd-confirm-cancel',
    },
    ok: {
      color: 'negative',
      unelevated: true,
      noCaps: true,
      label: t('qd.common.delete'),
      'data-testid': 'qd-confirm-ok',
    },
    persistent: true,
  }).onOk(async () => {
    try {
      await store.remove(chart.id)
      $q.notify({
        type: 'positive',
        message: t('qd.explore.list.deleted', { name: chart.slice_name }),
      })
      emit('deleted', chart.id)
      reload()
    } catch (e) {
      $q.notify({
        type: 'negative',
        message: t('qd.errors.deleteFailed', { message: errorMessage(e, t) }),
      })
    }
  })
}

async function exportCsv(chart: Chart): Promise<void> {
  const plugin = getVizPlugin(chart.viz_type)
  if (!plugin) return
  try {
    await csv.exportCsv(buildQueryContext(plugin, chart.params), chart.slice_name, {
      queryIndex: plugin.csvQueryIndex ?? 0,
    })
  } catch (e) {
    $q.notify({ type: 'negative', message: errorMessage(e, t) })
  }
}

watch([search, vizFilter, datasetFilter], () => void load({ ...pagination.value, page: 1 }))

onMounted(async () => {
  void load(pagination.value)
  try {
    datasets.value = (
      await api.datasets.list({
        page_size: 100,
        order_column: 'table_name',
        order_direction: 'asc',
      })
    ).result
  } catch {
    datasets.value = []
  }
})
</script>
