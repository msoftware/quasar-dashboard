<template>
  <div class="qd-table-chart" data-testid="qd-viz-table">
    <q-table
      v-model:pagination="pagination"
      flat
      dense
      class="qd-table-chart__table"
      :class="{ 'qd-table-chart__table--fixed': !!vm.columnWidth }"
      :table-style="fixedTableStyle"
      :rows="rows"
      :columns="qColumns"
      row-key="__idx"
      :loading="pageLoading"
      :virtual-scroll="virtual"
      :virtual-scroll-item-size="28"
      :virtual-scroll-sticky-size-start="28"
      :rows-per-page-options="vm.serverPagination ? [vm.pageSize] : [10, 25, 50, 100, 0]"
      :rows-per-page-label="t('qd.common.rowsPerPage')"
      :pagination-label="paginationLabel"
      :no-data-label="t('qd.common.noData')"
      :hide-pagination="virtual && !vm.serverPagination"
      :style="{ height: height ? `${height}px` : undefined }"
      binary-state-sort
      @request="onRequest"
    >
      <template #body-cell="scope">
        <q-td :props="scope" :style="cellStyle(scope.col.name, scope.value)">
          {{ formatCell(scope.col.name, scope.value) }}
        </q-td>
      </template>
      <template v-if="vm.totals" #bottom-row>
        <q-tr class="qd-table-chart__totals" data-testid="qd-table-totals">
          <q-td v-for="(col, i) in vm.columns" :key="col.name" :class="`text-${col.align}`">
            <template v-if="col.isMetric">{{ formatCell(col.name, vm.totals[col.name]) }}</template>
            <template v-else-if="i === 0">{{ t('qd.explore.table.total') }}</template>
          </q-td>
        </q-tr>
      </template>
    </q-table>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuasar, type QTableProps } from 'quasar'
import { isAbortError } from '../../api'
import { errorMessage } from '../../components/common/error-message'
import { useDashboardApi } from '../../composables/useDashboardApi'
import { useVizContext } from '../../composables/useVizContext'
import { QD_VIZ_EXTRA } from '../../keys'
import type { Dataset } from '../../types/domain'
import type { QueryResult, ResultValue } from '../../types/query'
import type { TableParams } from '../../types/viz'
import { contrastText } from '../../utils/colors'
import { formatValue } from '../../utils/format'
import { getVizPlugin } from '../registry'
import { buildQueryContext } from '../shared/query'
import { conditionalColor, transformTableProps } from './transformProps'

interface Pagination {
  page: number
  rowsPerPage: number
  rowsNumber?: number
  sortBy?: string | null
  descending?: boolean
}

const props = defineProps<{
  params: TableParams
  results: QueryResult[]
  width?: number
  height?: number
  dataset?: Dataset | null
}>()
const { t } = useI18n()
const $q = useQuasar()
const { context } = useVizContext(() => props.dataset)
const api = useDashboardApi()
const extra = inject(QD_VIZ_EXTRA, ref({ filters: [] }))

/** Server pagination: currently shown page (1-based) and its rows. */
const serverPage = ref(1)
const serverRows = shallowRef<QueryResult | null>(null)
const pageLoading = ref(false)

const vm = computed(() => {
  const results = serverRows.value ? [serverRows.value, ...props.results.slice(1)] : props.results
  return transformTableProps(props.params, results, context.value)
})
const rows = computed(() => vm.value.rows.map((r, i) => ({ __idx: i, ...r })))
const virtual = computed(() => !vm.value.serverPagination && rows.value.length >= 500)

/** Query context of the table (the first query is the paged one). */
function pageQuery() {
  const plugin = getVizPlugin('table')
  return plugin ? buildQueryContext(plugin, props.params, extra.value) : null
}
/** Identifies query and page size across refreshes. */
const queryKey = () => JSON.stringify([props.params.page_length, pageQuery()?.queries[0] ?? null])
let lastQueryKey = queryKey()

const pagination = ref<Pagination>({ page: 1, rowsPerPage: props.params.page_length ?? 25 })
watch(
  () => [props.params.page_length, props.results] as const,
  () => {
    const key = queryKey()
    const refresh = key === lastQueryKey
    lastQueryKey = key
    // a refresh of the same query (auto refresh, "refresh now") reloads the current page
    if (refresh && vm.value.serverPagination && serverPage.value > 1) {
      void loadPage(serverPage.value, true)
      return
    }
    pageController?.abort()
    serverPage.value = 1
    serverRows.value = null
    pagination.value = {
      page: 1,
      rowsPerPage: virtual.value ? 0 : (props.params.page_length ?? 25),
    }
  },
)
watch(
  vm,
  (v) => {
    if (v.serverPagination) {
      // total is unknown: show one more page while further rows exist
      pagination.value = {
        ...pagination.value,
        page: serverPage.value,
        rowsPerPage: v.pageSize,
        rowsNumber: (serverPage.value - 1) * v.pageSize + v.rows.length + (v.hasMore ? 1 : 0),
      }
    }
  },
  { immediate: true },
)

const qColumns = computed<QTableProps['columns']>(() =>
  vm.value.columns.map((c) => ({
    name: c.name,
    label: c.label,
    field: c.name,
    align: c.align,
    sortable: !vm.value.serverPagination,
    ...(vm.value.columnWidth && {
      style: `width: ${vm.value.columnWidth}px`,
      headerStyle: `width: ${vm.value.columnWidth}px`,
    }),
    sort: (a: ResultValue, b: ResultValue) =>
      a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1,
  })),
)

const fixedTableStyle = computed(() =>
  vm.value.columnWidth
    ? { width: `${vm.value.columnWidth * vm.value.columns.length}px` }
    : undefined,
)

function formatCell(column: string, value: ResultValue | undefined): string {
  const col = vm.value.columns.find((c) => c.name === column)
  return formatValue(value ?? null, col?.coltype, {
    numberFormat: col?.numberFormat ?? null,
    dateFormat: props.params.date_format,
    locale: context.value.locale,
  })
}

function cellStyle(column: string, value: ResultValue): Record<string, string> | undefined {
  const color = conditionalColor(vm.value.conditional, column, value)
  return color ? { backgroundColor: color, color: contrastText(color) } : undefined
}

function paginationLabel(first: number, last: number, total: number): string {
  const n = (v: number) => formatValue(v, 0, { numberFormat: ',d', locale: context.value.locale })
  return vm.value.serverPagination
    ? `${n(first)}–${n(last)}`
    : t('qd.common.rowsOf', { count: `${n(first)}–${n(last)}`, total: n(total) })
}

/** Server side paging: loads `page_length + 1` rows at the requested offset. */
function onRequest(req: { pagination: Pagination }): Promise<void> {
  return vm.value.serverPagination ? loadPage(req.pagination.page) : Promise.resolve()
}

/** Request of the page being loaded; a newer request aborts it (fast paging). */
let pageController: AbortController | null = null

async function loadPage(page: number, refresh = false): Promise<void> {
  const context = pageQuery()
  const first = context?.queries[0]
  if (!context || !first) return
  pageController?.abort()
  const controller = new AbortController()
  pageController = controller
  pageLoading.value = true
  try {
    const res = await api.chartData.query(
      {
        ...context,
        ...(refresh && { force: true }),
        queries: [
          {
            ...first,
            row_offset: (page - 1) * props.params.page_length,
            row_limit: props.params.page_length + 1,
          },
        ],
      },
      controller.signal,
    )
    if (pageController !== controller) return
    const result = res.result[0] ?? null
    // after a refresh the page may no longer exist: back to the first page
    if (refresh && page > 1 && !result?.data.length) {
      serverPage.value = 1
      serverRows.value = null
    } else {
      serverPage.value = page
      serverRows.value = result
    }
  } catch (e) {
    if (pageController !== controller || isAbortError(e)) return
    $q.notify({ type: 'negative', message: errorMessage(e, t) })
  } finally {
    if (pageController === controller) {
      pageController = null
      pageLoading.value = false
    }
  }
}

onBeforeUnmount(() => pageController?.abort())
</script>

<style lang="scss">
.qd-table-chart {
  height: 100%;
  &__table {
    height: 100%;
    td {
      font-variant-numeric: tabular-nums;
    }
    // with an automatic layout a column width is only a hint and gets squeezed to the content;
    // the table gets the summed width so spare space is not spread over the columns
    &--fixed table {
      table-layout: fixed;
      td,
      th {
        overflow: hidden;
        text-overflow: ellipsis;
      }
    }
    thead tr th {
      position: sticky;
      top: 0;
      z-index: 1;
      background: var(--qd-surface, #fff);
    }
  }
  &__totals td {
    font-weight: 600;
    border-top: 2px solid rgba(0, 0, 0, 0.24);
  }
}
.body--dark .qd-table-chart__table thead tr th {
  background: var(--qd-surface-dark, #1d1d1d);
}
</style>
