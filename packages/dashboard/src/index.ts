/**
 * `@jentsch/quasar-dashboard` – Superset-like dashboard library for Quasar 2.
 * Only the exports of this module are public API.
 */
// global `.qd-*` styles; bundled into dist/style.css together with the component styles
import './styles/index.scss'
export { createQuasarDashboard } from './plugin'
export type { QuasarDashboardOptions } from './plugin'
// Page components (router independent, navigation via events/props)
export { default as QdDatasetBrowser } from './components/dataset/QdDatasetBrowser.vue'
export { default as QdDatasetPreview } from './components/dataset/QdDatasetPreview.vue'
export { default as QdChartList } from './components/explore/QdChartList.vue'
export { default as QdChartBuilder } from './components/explore/QdChartBuilder.vue'
export { default as QdChartRenderer } from './components/explore/QdChartRenderer.vue'
export { default as QdDashboardList } from './components/dashboard/QdDashboardList.vue'
export { default as QdDashboard } from './components/dashboard/QdDashboard.vue'
// Composables
export {
  useChartData,
  useAutoRefresh,
  useNativeFilters,
  useCsvExport,
  useDashboardApi,
} from './composables'
export type {
  ChartDataStatus,
  UseChartDataOptions,
  UseAutoRefreshOptions,
  UseAutoRefreshReturn,
  UseNativeFiltersSource,
} from './composables'
export type { VisibilitySource } from './composables/useAutoRefresh'
// Errors and the typed REST API (`useDashboardApi()`)
export { ApiError, isApiError, isAbortError } from './api'
export type { ApiErrorKind, DashboardApi } from './api'
// Stores, registry, i18n, types
export {
  useDatasetStore,
  useChartStore,
  useDashboardStore,
  useExploreStore,
  useDashboardViewStore,
} from './stores'
export type {
  RunStatus,
  SaveChartOptions,
  ChartItemState,
  ChartItemStatus,
  DashboardProperties,
  DashboardViewStore,
} from './stores'
export type {
  ChartFilterState,
  FilterValues,
  AppliedNativeFilter,
  RejectReason,
} from './utils/native-filters'
export { registerVizType, getVizPlugin, listVizPlugins } from './viz/registry'
export { messages as qdMessages } from './i18n'
export * from './types'
