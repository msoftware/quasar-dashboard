<template>
  <div class="qd-dataset-browser column q-gutter-y-md" data-testid="qd-dataset-browser">
    <div class="row items-center q-col-gutter-sm">
      <div class="col-12 col-sm-6 col-md-5">
        <q-input
          v-model="search"
          dense
          outlined
          clearable
          debounce="300"
          :placeholder="t('qd.dataset.searchPlaceholder')"
          :aria-label="t('qd.dataset.searchPlaceholder')"
          data-testid="qd-dataset-search"
        >
          <template #prepend><q-icon name="search" /></template>
        </q-input>
      </div>
      <div class="col-12 col-sm-6 col-md-4">
        <q-select
          v-model="databaseId"
          dense
          outlined
          clearable
          emit-value
          map-options
          :options="databaseOptions"
          :label="t('qd.dataset.filterDatabase')"
          data-testid="qd-dataset-database-filter"
        />
      </div>
    </div>

    <q-banner v-if="store.error" class="bg-negative text-white" rounded data-testid="qd-list-error">
      {{ errorText }}
      <template #action>
        <q-btn flat color="white" no-caps :label="t('qd.common.retry')" @click="reload" />
      </template>
    </q-banner>

    <qd-list-skeleton v-if="store.loading && store.list.length === 0" />
    <qd-empty-state
      v-else-if="!store.loading && store.list.length === 0 && !store.error"
      icon="table_view"
      :title="t('qd.dataset.empty')"
      :hint="t('qd.dataset.emptyHint')"
    />
    <q-table
      v-else
      v-model:pagination="pagination"
      flat
      bordered
      row-key="id"
      class="qd-dataset-browser__table"
      data-testid="qd-dataset-table"
      :rows="store.list"
      :columns="columns"
      :loading="store.loading"
      :rows-per-page-options="[10, 25, 50, 100]"
      :rows-per-page-label="t('qd.common.rowsPerPage')"
      :pagination-label="
        (a: number, b: number, total: number) =>
          t('qd.common.rowsOf', { count: `${a}–${b}`, total })
      "
      :no-data-label="t('qd.dataset.empty')"
      binary-state-sort
      @request="onRequest"
      @row-click="(_e: Event, row: DatasetListItem) => emit('select', row.id)"
    >
      <template #body-cell-table_name="scope">
        <q-td :props="scope">
          <a
            href="#"
            class="qd-link text-weight-medium"
            data-testid="qd-dataset-link"
            @click.prevent.stop="emit('select', scope.row.id)"
          >
            {{ scope.row.table_name }}
          </a>
          <div v-if="scope.row.description" class="text-caption qd-muted ellipsis">
            {{ scope.row.description }}
          </div>
        </q-td>
      </template>
      <template #body-cell-actions="scope">
        <q-td :props="scope" auto-width>
          <q-btn
            flat
            round
            dense
            color="primary"
            icon="add_chart"
            :aria-label="t('qd.dataset.createChart')"
            data-testid="qd-dataset-create-chart"
            @click.stop="emit('create-chart', scope.row.id)"
          >
            <q-tooltip>{{ t('qd.dataset.createChart') }}</q-tooltip>
          </q-btn>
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
import type { QTableProps } from 'quasar'
import { useDashboardApi } from '../../composables/useDashboardApi'
import { useFormat } from '../../composables/useFormat'
import { useDatasetStore } from '../../stores/datasets'
import type { ListFilter, ListQuery } from '../../types/api'
import type { Database, DatasetListItem, Id } from '../../types/domain'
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

const props = withDefaults(defineProps<{ pageSize?: number }>(), { pageSize: 25 })
const emit = defineEmits<{ select: [Id]; 'create-chart': [Id] }>()
const { t } = useI18n()
const api = useDashboardApi()
const store = useDatasetStore()
const fmt = useFormat()

const search = ref<string | null>('')
const databaseId = ref<Id | null>(null)
const databases = shallowRef<Database[]>([])
const pagination = ref<Pagination>({
  page: 1,
  rowsPerPage: props.pageSize,
  rowsNumber: 0,
  sortBy: 'table_name',
  descending: false,
})

const databaseOptions = computed(() => [
  ...databases.value.map((d) => ({ value: d.id, label: d.database_name })),
])
const errorText = computed(() => errorMessage(store.error, t))

const columns = computed<QTableProps['columns']>(() => [
  {
    name: 'table_name',
    label: t('qd.dataset.table.name'),
    field: 'table_name',
    align: 'left',
    sortable: true,
  },
  {
    name: 'database',
    label: t('qd.dataset.table.database'),
    field: (row: DatasetListItem) => row.database.database_name,
    align: 'left',
    sortable: true,
  },
  {
    name: 'schema',
    label: t('qd.dataset.table.schema'),
    field: 'schema',
    align: 'left',
    sortable: true,
  },
  {
    name: 'column_count',
    label: t('qd.dataset.table.columnCount'),
    field: 'column_count',
    align: 'right',
    sortable: true,
  },
  {
    name: 'changed_on',
    label: t('qd.dataset.table.changedOn'),
    field: 'changed_on',
    align: 'left',
    sortable: true,
    format: (v: string) => fmt.date(v, '%Y-%m-%d %H:%M'),
  },
  { name: 'actions', label: t('qd.common.actions'), field: 'id', align: 'right' },
])

/** `q` for the current UI state (FR-DS-1). */
function buildQuery(p: Pagination): ListQuery {
  const filters: ListFilter[] = []
  const term = (search.value ?? '').trim()
  if (term) filters.push({ col: 'table_name', opr: 'ct', value: term })
  if (databaseId.value !== null)
    filters.push({ col: 'database', opr: 'eq', value: databaseId.value })
  return {
    ...(filters.length > 0 && { filters }),
    order_column: p.sortBy ?? 'table_name',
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

function onRequest(req: { pagination: Pagination }): void {
  void load(req.pagination)
}

function reload(): void {
  void load(pagination.value)
}

watch([search, databaseId], () => void load({ ...pagination.value, page: 1 }))

onMounted(async () => {
  void load(pagination.value)
  try {
    databases.value = (await api.databases.list({ page_size: 100 })).result
  } catch {
    databases.value = []
  }
})
</script>

<style lang="scss">
.qd-dataset-browser {
  &__table tbody tr {
    cursor: pointer;
  }
}
.qd-link {
  color: var(--q-primary);
  text-decoration: none;
  &:hover,
  &:focus-visible {
    text-decoration: underline;
  }
}
.qd-muted {
  opacity: 0.75;
}
</style>
