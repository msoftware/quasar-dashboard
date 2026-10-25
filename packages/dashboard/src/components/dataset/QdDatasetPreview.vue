<template>
  <div class="qd-dataset-preview" data-testid="qd-dataset-preview">
    <qd-list-skeleton v-if="loading && !dataset" />
    <qd-error-card
      v-else-if="loadError && !dataset"
      :error="loadError"
      :title="t('qd.errors.loadFailed')"
      testid="qd-dataset-error"
      @retry="loadDataset"
    />
    <template v-else-if="dataset">
      <div class="row items-start q-col-gutter-md q-mb-md">
        <div class="col">
          <div class="text-h5" data-testid="qd-dataset-title">{{ dataset.table_name }}</div>
          <div class="text-body2 qd-muted">
            {{ dataset.database.database_name
            }}<template v-if="dataset.schema"> · {{ dataset.schema }}</template>
          </div>
          <div v-if="dataset.description" class="text-body2 q-mt-xs">{{ dataset.description }}</div>
        </div>
        <div class="col-auto">
          <q-btn
            unelevated
            no-caps
            color="primary"
            icon="add_chart"
            :label="t('qd.dataset.createChart')"
            data-testid="qd-create-chart"
            @click="emit('create-chart', dataset.id)"
          />
        </div>
      </div>

      <div class="row q-col-gutter-md">
        <!-- (a) columns and (b) metrics -->
        <div class="col-12 col-md-4">
          <q-card flat bordered>
            <q-tabs
              v-model="metaTab"
              dense
              align="justify"
              no-caps
              active-color="primary"
              indicator-color="primary"
            >
              <q-tab
                name="columns"
                :label="`${t('qd.dataset.tabs.columns')} (${dataset.columns.length})`"
                data-testid="qd-preview-tab-columns"
              />
              <q-tab
                name="metrics"
                :label="`${t('qd.dataset.tabs.metrics')} (${dataset.metrics.length})`"
                data-testid="qd-preview-tab-metrics"
              />
            </q-tabs>
            <q-separator />
            <q-tab-panels v-model="metaTab" animated class="qd-dataset-preview__meta">
              <q-tab-panel name="columns" class="q-pa-none">
                <q-list separator dense data-testid="qd-column-list">
                  <q-item v-for="c in dataset.columns" :key="c.id" data-testid="qd-column-item">
                    <q-item-section avatar>
                      <qd-column-type-icon :type="c.type_generic" />
                    </q-item-section>
                    <q-item-section>
                      <q-item-label class="text-weight-medium">{{
                        c.verbose_name ?? c.column_name
                      }}</q-item-label>
                      <q-item-label caption>{{ c.column_name }} · {{ c.type }}</q-item-label>
                    </q-item-section>
                    <q-item-section side>
                      <div class="row q-gutter-xs justify-end">
                        <q-badge
                          v-if="c.groupby"
                          outline
                          class="qd-flag qd-flag--groupby"
                          :label="t('qd.dataset.flags.groupby')"
                        />
                        <q-badge
                          v-if="c.filterable"
                          outline
                          class="qd-flag qd-flag--filterable"
                          :label="t('qd.dataset.flags.filterable')"
                        />
                        <q-badge
                          v-if="c.column_name === dataset.main_dttm_col"
                          class="qd-flag qd-flag--main-dttm"
                          :label="t('qd.dataset.flags.mainDttm')"
                          :title="t('qd.dataset.flags.mainDttmHint')"
                          data-testid="qd-column-main-dttm"
                        />
                        <q-badge
                          v-else-if="c.is_dttm"
                          outline
                          class="qd-flag qd-flag--temporal"
                          :label="t('qd.dataset.flags.temporal')"
                        />
                      </div>
                    </q-item-section>
                  </q-item>
                </q-list>
              </q-tab-panel>
              <q-tab-panel name="metrics" class="q-pa-none">
                <div v-if="dataset.metrics.length === 0" class="q-pa-md text-body2 qd-muted">
                  {{ t('qd.dataset.noMetrics') }}
                </div>
                <q-list v-else separator dense data-testid="qd-metric-list">
                  <q-item v-for="m in dataset.metrics" :key="m.id">
                    <q-item-section avatar>
                      <q-icon name="functions" color="primary" />
                    </q-item-section>
                    <q-item-section>
                      <q-item-label class="text-weight-medium">{{
                        m.verbose_name ?? m.metric_name
                      }}</q-item-label>
                      <q-item-label caption>
                        <code>{{ m.expression }}</code>
                      </q-item-label>
                    </q-item-section>
                    <q-item-section v-if="m.d3format" side>
                      <q-badge outline color="grey-8" :label="m.d3format" />
                    </q-item-section>
                  </q-item>
                </q-list>
              </q-tab-panel>
            </q-tab-panels>
          </q-card>
        </div>

        <!-- (c) data preview -->
        <div class="col-12 col-md-8">
          <q-card flat bordered>
            <q-card-section class="row items-center q-col-gutter-sm">
              <div class="col-12 col-lg-7">
                <div class="text-caption qd-muted q-mb-xs">
                  {{ t('qd.dataset.previewFilters') }}
                </div>
                <adhoc-filter-control v-model="filters" :dataset="dataset" />
              </div>
              <div class="col-12 col-lg-5">
                <div class="text-caption qd-muted q-mb-xs">{{ t('qd.timeRange.label') }}</div>
                <time-range-control v-model="timeRange" :disable="!dataset.main_dttm_col" />
              </div>
            </q-card-section>
            <q-separator />
            <div class="row items-center q-px-md q-py-xs text-caption qd-muted">
              <span data-testid="qd-preview-rowcount">{{
                t('qd.common.rows', { count: rowcountLabel })
              }}</span>
              <q-space />
              <span v-if="durationMs !== null">{{
                t('qd.common.duration', { ms: durationMs })
              }}</span>
            </div>
            <qd-error-card
              v-if="dataError"
              :error="dataError"
              testid="qd-preview-error"
              @retry="loadPage(page)"
            />
            <qd-empty-state
              v-else-if="result && result.rowcount === 0"
              icon="search_off"
              :title="t('qd.common.noResults')"
              testid="qd-empty-result"
            />
            <qd-result-table
              v-else
              :result="result"
              :loading="dataLoading"
              :rows-number="result?.rowcount ?? 0"
              :page="page"
              :rows-per-page="PAGE_SIZE"
              @request="(p) => loadPage(p.page)"
            />
          </q-card>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toApiError, type ApiError } from '../../api'
import { useDashboardApi } from '../../composables/useDashboardApi'
import { useFormat } from '../../composables/useFormat'
import { useDatasetStore } from '../../stores/datasets'
import type { Dataset, Id } from '../../types/domain'
import type { QueryFilter, QueryResult } from '../../types/query'
import AdhocFilterControl from '../explore/controls/AdhocFilterControl.vue'
import TimeRangeControl from '../explore/controls/TimeRangeControl.vue'
import QdColumnTypeIcon from '../common/QdColumnTypeIcon.vue'
import QdEmptyState from '../common/QdEmptyState.vue'
import QdErrorCard from '../common/QdErrorCard.vue'
import QdListSkeleton from '../common/QdListSkeleton.vue'
import QdResultTable from '../common/QdResultTable.vue'

/** Page size of the data preview (FR-DS-2: row_limit 100, paging via row_offset). */
const PAGE_SIZE = 100

const props = defineProps<{ datasetId: Id }>()
const emit = defineEmits<{ 'create-chart': [Id] }>()
const { t } = useI18n()
const api = useDashboardApi()
const datasets = useDatasetStore()
const fmt = useFormat()

const dataset = shallowRef<Dataset | null>(null)
const loading = ref(false)
const loadError = shallowRef<ApiError | null>(null)
const metaTab = ref<'columns' | 'metrics'>('columns')
const filters = ref<QueryFilter[]>([])
const timeRange = ref('No filter')
const page = ref(1)
const result = shallowRef<QueryResult | null>(null)
const dataLoading = ref(false)
const dataError = shallowRef<ApiError | null>(null)
const durationMs = ref<number | null>(null)
let controller: AbortController | null = null
/** Query of the latest request: resetting filters on load must not send the same query again. */
let requestedKey = ''
const queryKey = (p: number) =>
  JSON.stringify([dataset.value?.id, filters.value, timeRange.value, p])

const rowcountLabel = computed(() => (result.value ? fmt.number(result.value.rowcount, ',d') : '–'))

async function loadDataset(): Promise<void> {
  loading.value = true
  loadError.value = null
  try {
    dataset.value = await datasets.fetchOne(props.datasetId)
    filters.value = []
    timeRange.value = 'No filter'
    await loadPage(1)
  } catch (e) {
    loadError.value = toApiError(e)
  } finally {
    loading.value = false
  }
}

/** Raw rows (`metrics: null`, all columns, `result_type: 'samples'`) with server side paging. */
async function loadPage(p: number): Promise<void> {
  const ds = dataset.value
  if (!ds) return
  controller?.abort()
  const c = new AbortController()
  controller = c
  requestedKey = queryKey(p)
  page.value = p
  dataLoading.value = true
  dataError.value = null
  const started = performance.now()
  try {
    const res = await api.chartData.query(
      {
        datasource: { id: ds.id, type: 'table' },
        queries: [
          {
            columns: ds.columns.map((col) => col.column_name),
            metrics: null,
            filters: filters.value,
            granularity: ds.main_dttm_col,
            time_range: timeRange.value,
            row_limit: PAGE_SIZE,
            row_offset: (p - 1) * PAGE_SIZE,
          },
        ],
        result_format: 'json',
        result_type: 'samples',
      },
      c.signal,
    )
    if (controller !== c) return
    result.value = res.result[0] ?? null
    durationMs.value = Math.round(performance.now() - started)
  } catch (e) {
    const err = toApiError(e, c.signal)
    if (!err.isAbort && controller === c) dataError.value = err
  } finally {
    if (controller === c) {
      dataLoading.value = false
      controller = null
    }
  }
}

watch(() => props.datasetId, loadDataset, { immediate: true })
watch(
  [filters, timeRange],
  () => {
    if (queryKey(1) !== requestedKey) void loadPage(1)
  },
  { deep: true },
)
onBeforeUnmount(() => controller?.abort())
</script>

<style lang="scss">
.qd-dataset-preview {
  &__meta {
    max-height: 560px;
    overflow: auto;
  }
  code {
    font-size: 12px;
  }
}
</style>
