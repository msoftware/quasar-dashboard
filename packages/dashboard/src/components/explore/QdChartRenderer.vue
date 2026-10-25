<template>
  <div
    ref="root"
    class="qd-chart-renderer"
    :class="{ 'qd-chart-renderer--stale': stale }"
    role="figure"
    :aria-label="ariaLabel"
    :aria-busy="currentStatus === 'loading'"
    data-testid="qd-chart-renderer"
  >
    <div
      v-if="titleVisible && displayTitle"
      class="qd-chart-renderer__title text-subtitle2 ellipsis"
    >
      {{ displayTitle }}
    </div>
    <div class="qd-chart-renderer__body">
      <qd-error-card v-if="currentStatus === 'error'" :error="currentError" @retry="retry" />
      <qd-empty-state
        v-else-if="isEmpty"
        icon="search_off"
        :title="t('qd.common.noResults')"
        testid="qd-empty-result"
      />
      <component
        :is="plugin.component"
        v-else-if="plugin && currentParams && currentResults.length > 0"
        :params="currentParams"
        :results="currentResults"
        :width="size.width"
        :height="size.height"
        :dataset="dataset"
      />
      <slot v-else-if="currentStatus !== 'loading'" name="placeholder" />
      <qd-loading-overlay v-if="currentStatus === 'loading'" :label="t('qd.common.loading')" />
    </div>
  </div>
</template>

<script setup lang="ts">
import QdLoadingOverlay from '../common/QdLoadingOverlay.vue'
import {
  computed,
  onBeforeUnmount,
  onMounted,
  provide,
  reactive,
  ref,
  shallowRef,
  toRef,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import type { ApiError } from '../../api'
import { useChartData } from '../../composables/useChartData'
import { QD_VIZ_EXTRA } from '../../keys'
import { useChartStore } from '../../stores/charts'
import { useDatasetStore } from '../../stores/datasets'
import type { Chart, Dataset, Id } from '../../types/domain'
import type { QueryResult } from '../../types/query'
import type { ChartParams, ExtraFormData } from '../../types/viz'
import { getVizPlugin } from '../../viz/registry'
import QdEmptyState from '../common/QdEmptyState.vue'
import QdErrorCard from '../common/QdErrorCard.vue'

export type RendererStatus = 'idle' | 'loading' | 'success' | 'error'

const props = withDefaults(
  defineProps<{
    /** Saved chart to load and render (self-loading mode). */
    chartId?: Id | null
    /** Chart parameters (controlled mode together with `results`, or self-loading). */
    params?: ChartParams | null
    /** Query results; if given, the renderer does not query itself. */
    results?: QueryResult[] | null
    /** Status/error in controlled mode. */
    status?: RendererStatus
    error?: ApiError | Error | null
    /** Native filter overrides. */
    extra?: ExtraFormData
    title?: string | null
    /** Title above the chart; `null` follows the chart option `show_title` (default on). */
    showTitle?: boolean | null
    /** Preview is outdated (explore). */
    stale?: boolean
    dataset?: Dataset | null
  }>(),
  {
    chartId: null,
    params: null,
    results: null,
    status: 'idle',
    error: null,
    extra: () => ({ filters: [] }),
    title: null,
    showTitle: null,
    stale: false,
    dataset: null,
  },
)
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()
const charts = useChartStore()
const datasets = useDatasetStore()

const root = ref<HTMLElement | null>(null)
const size = reactive({ width: 0, height: 0 })
const chart = shallowRef<Chart | null>(null)
const chartError = shallowRef<ApiError | null>(null)

const controlled = computed(() => props.results !== null)
const selfParams = computed<ChartParams | null>(() => props.params ?? chart.value?.params ?? null)
const data = useChartData(() => (controlled.value ? null : selfParams.value), toRef(props, 'extra'))

const currentParams = computed(() => (controlled.value ? props.params : selfParams.value))
const currentResults = computed<QueryResult[]>(() =>
  controlled.value ? (props.results ?? []) : data.results.value,
)
const plugin = computed(() => getVizPlugin(currentParams.value?.viz_type))
/** Viz type of the params that is not registered (e.g. a host's own type missing in this app). */
const unknownType = computed(() =>
  currentParams.value?.viz_type && !plugin.value ? currentParams.value.viz_type : null,
)
const currentStatus = computed<RendererStatus>(() => {
  if (chartError.value || unknownType.value) return 'error'
  if (controlled.value) return props.status
  return data.status.value
})
const currentError = computed(
  () =>
    chartError.value ??
    (unknownType.value
      ? new Error(t('qd.errors.unknownVizType', { type: unknownType.value }))
      : controlled.value
        ? props.error
        : data.error.value),
)
const isEmpty = computed(
  () =>
    currentStatus.value !== 'loading' &&
    currentResults.value.length > 0 &&
    (currentResults.value[0]?.rowcount ?? 0) === 0,
)
const displayTitle = computed(() => props.title ?? chart.value?.slice_name ?? '')
const titleVisible = computed(() => props.showTitle ?? currentParams.value?.show_title !== false)
const ariaLabel = computed(() =>
  t('qd.a11y.chart', {
    type: plugin.value ? t(`qd.${plugin.value.labelKey}`) : '',
    name: displayTitle.value,
  }),
)
const dataset = computed(() => props.dataset ?? datasets.get(chart.value?.datasource_id))

provide(QD_VIZ_EXTRA, toRef(props, 'extra'))

watch(
  () => props.chartId,
  async (id) => {
    chartError.value = null
    if (!id) {
      chart.value = null
      return
    }
    try {
      chart.value = await charts.fetchOne(id)
      void datasets.fetchOne(chart.value.datasource_id).catch(() => null)
    } catch (e) {
      chartError.value = e as ApiError
    }
  },
  { immediate: true },
)

function retry(): void {
  emit('retry')
  if (!controlled.value) void data.refresh(true)
}

let observer: ResizeObserver | null = null
onMounted(() => {
  if (!root.value || typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(([entry]) => {
    if (!entry) return
    size.width = Math.round(entry.contentRect.width)
    size.height = Math.round(entry.contentRect.height)
  })
  observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

defineExpose({ refresh: (force = false) => data.refresh(force) })
</script>

<style lang="scss">
.qd-chart-renderer {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  &__title {
    flex: none;
    padding: 0 4px 4px;
  }
  &__body {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
  }
  &--stale &__body {
    opacity: 0.55;
  }
}
</style>
