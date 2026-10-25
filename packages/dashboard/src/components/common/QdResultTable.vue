<template>
  <q-table
    class="qd-result-table"
    data-testid="qd-result-table"
    flat
    dense
    :rows="rows"
    :columns="columns"
    :row-key="rowKey"
    :loading="loading"
    :pagination="pagination"
    :rows-per-page-options="rowsPerPageOptions"
    :virtual-scroll="virtual"
    :virtual-scroll-item-size="28"
    :virtual-scroll-sticky-size-start="28"
    :style="virtual ? { height } : { maxHeight }"
    :no-data-label="t('qd.common.noData')"
    :rows-per-page-label="t('qd.common.rowsPerPage')"
    :pagination-label="paginationLabel"
    :loading-label="t('qd.common.loading')"
    binary-state-sort
    @request="onRequest"
    @update:pagination="onPagination"
  >
    <template #loading>
      <qd-loading-overlay />
    </template>
  </q-table>
</template>

<script setup lang="ts">
import QdLoadingOverlay from './QdLoadingOverlay.vue'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { QTableProps } from 'quasar'
import type { QueryResult, ResultValue } from '../../types/query'
import { useFormat } from '../../composables/useFormat'

export interface ResultTablePagination {
  page: number
  rowsPerPage: number
  rowsNumber?: number
  sortBy?: string | null
  descending?: boolean
}

const props = withDefaults(
  defineProps<{
    result: QueryResult | null
    loading?: boolean
    /** Server side pagination: total number of rows. */
    rowsNumber?: number | null
    page?: number
    rowsPerPage?: number
    numberFormat?: string
    dateFormat?: string
    /** Virtual scrolling (≥ 500 rows) needs a fixed height. */
    height?: string
    /** Max. height when not virtual-scrolling (sticky header, scrollable body). */
    maxHeight?: string
  }>(),
  {
    loading: false,
    rowsNumber: null,
    page: 1,
    rowsPerPage: 25,
    numberFormat: 'SMART_NUMBER',
    dateFormat: 'smart_date',
    height: '420px',
    maxHeight: '560px',
  },
)
const emit = defineEmits<{ request: [ResultTablePagination] }>()
const { t } = useI18n()
const fmt = useFormat()

const serverSide = computed(() => props.rowsNumber !== null)
const rows = computed(() => (props.result?.data ?? []).map((r, i) => ({ __idx: i, ...r })))
const virtual = computed(() => !serverSide.value && rows.value.length >= 500)
const rowKey = '__idx'
const rowsPerPageOptions = computed(() =>
  serverSide.value ? [props.rowsPerPage] : [10, 25, 50, 100, 0],
)

const local = ref<ResultTablePagination>({ page: props.page, rowsPerPage: props.rowsPerPage })
watch(
  () => [props.page, props.rowsPerPage] as const,
  ([page, rowsPerPage]) => (local.value = { ...local.value, page, rowsPerPage }),
)
const pagination = computed(() =>
  serverSide.value
    ? { ...local.value, rowsNumber: props.rowsNumber ?? 0 }
    : virtual.value
      ? { ...local.value, rowsPerPage: 0 }
      : local.value,
)

const columns = computed<QTableProps['columns']>(() =>
  (props.result?.colnames ?? []).map((name, i) => {
    const coltype = props.result?.coltypes[i]
    return {
      name,
      label: name,
      field: (row: Record<string, ResultValue>) => row[name],
      align: coltype === 0 ? ('right' as const) : ('left' as const),
      sortable: !serverSide.value,
      format: (v: ResultValue) =>
        fmt.value(v, coltype, { numberFormat: props.numberFormat, dateFormat: props.dateFormat }),
      sort: (a: ResultValue, b: ResultValue) =>
        a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1,
    }
  }),
)

function paginationLabel(first: number, last: number, total: number): string {
  const n = (v: number) => fmt.number(v, ',d')
  return t('qd.common.rowsOf', { count: `${n(first)}–${n(last)}`, total: n(total) })
}

function onRequest(req: { pagination: ResultTablePagination }): void {
  local.value = { ...req.pagination }
  emit('request', req.pagination)
}

function onPagination(p: ResultTablePagination): void {
  if (!serverSide.value) local.value = p
}
</script>

<style lang="scss">
.qd-result-table {
  thead tr th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--qd-surface, #fff);
  }
  td {
    font-variant-numeric: tabular-nums;
  }
}
.body--dark .qd-result-table thead tr th {
  background: var(--qd-surface-dark, #1d1d1d);
}
</style>
