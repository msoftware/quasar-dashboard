<template>
  <div ref="root" class="qd-dashboard column no-wrap" data-testid="qd-dashboard">
    <qd-list-skeleton v-if="store.loading && !store.dashboard" :rows="8" />
    <qd-error-card
      v-else-if="store.loadError && !store.dashboard"
      :error="store.loadError"
      :title="t('qd.errors.loadFailed')"
      testid="qd-dashboard-error"
      @retry="load"
    />
    <template v-else-if="store.dashboard">
      <!-- header -->
      <div class="qd-dashboard__header row items-center q-gutter-sm q-pb-sm">
        <h2 class="qd-dashboard__title text-h5 q-my-none ellipsis" data-testid="qd-dashboard-title">
          {{ store.properties?.dashboard_title }}
        </h2>
        <q-badge
          v-if="!store.properties?.published"
          outline
          color="grey-8"
          :label="t('qd.dashboard.draft')"
        />
        <q-badge
          v-if="store.editMode"
          color="deep-orange-10"
          :label="t('qd.dashboard.editing')"
          data-testid="qd-edit-badge"
        />
        <q-space />

        <template v-if="!store.editMode">
          <refresh-menu
            v-model="store.refreshInterval"
            :intervals="options.refreshIntervals"
            :last-refreshed="store.lastRefreshed"
            :refreshing="refreshing"
            @refresh="refreshNow"
          />
          <q-btn
            v-if="editable"
            outline
            no-caps
            color="primary"
            icon="edit"
            :label="t('qd.dashboard.edit')"
            data-testid="qd-dashboard-edit"
            @click="enterEdit"
          />
        </template>
        <template v-else>
          <q-btn
            flat
            round
            dense
            icon="undo"
            :disable="!store.canUndo"
            :aria-label="t('qd.common.undo')"
            data-testid="qd-undo"
            @click="store.undo()"
          >
            <q-tooltip>{{ t('qd.common.undo') }}</q-tooltip>
          </q-btn>
          <q-btn
            flat
            round
            dense
            icon="redo"
            :disable="!store.canRedo"
            :aria-label="t('qd.common.redo')"
            data-testid="qd-redo"
            @click="store.redo()"
          >
            <q-tooltip>{{ t('qd.common.redo') }}</q-tooltip>
          </q-btn>
          <q-btn
            flat
            no-caps
            icon="tune"
            :label="t('qd.dashboard.properties')"
            data-testid="qd-dashboard-properties"
            @click="propertiesDialog = true"
          />
          <q-btn
            flat
            no-caps
            icon="filter_alt"
            :label="t('qd.dashboard.manageFilters')"
            data-testid="qd-dashboard-manage-filters"
            @click="filterDialog = true"
          />
          <q-btn
            flat
            no-caps
            color="negative"
            :label="t('qd.dashboard.discardChanges')"
            data-testid="qd-dashboard-discard"
            @click="discard"
          />
          <q-btn
            unelevated
            no-caps
            color="primary"
            icon="save"
            :label="t('qd.dashboard.saveChanges')"
            :loading="store.saving"
            data-testid="qd-dashboard-save"
            @click="save"
          />
        </template>

        <!-- host extension: own buttons in the header (both modes) -->
        <slot name="header-actions" :dashboard="store.dashboard" :edit-mode="store.editMode" />
        <q-btn
          flat
          round
          dense
          icon="more_vert"
          :aria-label="t('qd.common.more')"
          data-testid="qd-dashboard-menu"
        >
          <q-menu auto-close>
            <q-list dense style="min-width: 200px" role="menu">
              <q-item clickable data-testid="qd-dashboard-reload-all" @click="refreshNow">
                <q-item-section avatar><q-icon name="refresh" /></q-item-section>
                <q-item-section>{{ t('qd.dashboard.reloadAll') }}</q-item-section>
              </q-item>
              <q-item clickable data-testid="qd-dashboard-fullscreen" @click="toggleFullscreen">
                <q-item-section avatar><q-icon name="fullscreen" /></q-item-section>
                <q-item-section>{{ t('qd.common.fullscreen') }}</q-item-section>
              </q-item>
              <!-- host extension: own entries (QItem clickable); the menu closes on click -->
              <template v-if="$slots.menu">
                <q-separator />
                <slot name="menu" :dashboard="store.dashboard" />
              </template>
            </q-list>
          </q-menu>
        </q-btn>
      </div>
      <div v-if="store.dashboard.description" class="text-body2 qd-muted q-pb-sm">
        {{ store.dashboard.description }}
      </div>

      <!-- body: filter bar | grid | elements panel -->
      <div class="qd-dashboard__body row no-wrap col">
        <aside v-if="filterBarOpen" class="qd-dashboard__filters">
          <filter-bar @manage="filterDialog = true" @collapse="filterBarOpen = false" />
        </aside>
        <q-btn
          v-else
          flat
          dense
          class="qd-dashboard__filters-toggle"
          icon="filter_alt"
          :aria-label="t('qd.dashboard.filterBar.expand')"
          data-testid="qd-filter-expand"
          @click="filterBarOpen = true"
        >
          <q-badge
            v-if="appliedFilterCount > 0"
            floating
            color="primary"
            :label="appliedFilterCount"
          />
        </q-btn>

        <main class="col qd-dashboard__main">
          <qd-empty-state
            v-if="store.items.length === 0"
            icon="dashboard_customize"
            :title="t('qd.dashboard.noItems')"
            :hint="
              store.editMode ? t('qd.dashboard.noItemsEditHint') : t('qd.dashboard.noItemsHint')
            "
            :action-label="editable && !store.editMode ? t('qd.dashboard.edit') : undefined"
            action-icon="edit"
            testid="qd-dashboard-empty"
            @action="enterEdit"
          />
          <dashboard-grid
            v-if="store.position && (store.items.length > 0 || store.editMode)"
            :layout="store.position.layout"
            :editable="store.editMode"
            :cols="store.position.columns"
            :row-height="store.position.rowHeight"
            @update:layout="store.updateLayout"
            @drop="onDrop"
          >
            <template #item="{ item }">
              <dashboard-chart-item
                v-if="chartItemOf(item.i)"
                :item="chartItemOf(item.i)!"
                @open-chart="(id) => emit('open-chart', id)"
              >
                <template v-if="$slots['item-menu']" #menu="menuProps">
                  <slot name="item-menu" v-bind="menuProps" />
                </template>
              </dashboard-chart-item>
              <dashboard-markdown-item
                v-else-if="markdownItemOf(item.i)"
                :item="markdownItemOf(item.i)!"
              />
            </template>
          </dashboard-grid>
        </main>

        <aside v-if="store.editMode" class="qd-dashboard__elements">
          <elements-panel @add-chart="addChart" @add-markdown="addMarkdown" />
        </aside>
      </div>

      <dashboard-properties-dialog v-model="propertiesDialog" />
      <filter-config-dialog v-model="filterDialog" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { useAutoRefresh } from '../../composables/useAutoRefresh'
import { useDashboardOptions } from '../../composables/useDashboardApi'
import { useDirtyGuard } from '../../composables/useDirtyGuard'
import { releaseDashboardViewStore, retainDashboardViewStore } from '../../stores/dashboard-view'
import type {
  ChartDashboardItem,
  ChartItemMenuSlotProps,
  Dashboard,
  DashboardItem,
  Id,
  MarkdownDashboardItem,
} from '../../types/domain'
import type { FilterValues } from '../../utils/native-filters'
import QdEmptyState from '../common/QdEmptyState.vue'
import QdErrorCard from '../common/QdErrorCard.vue'
import QdListSkeleton from '../common/QdListSkeleton.vue'
import { errorMessage } from '../common/error-message'
import FilterBar from '../filters/FilterBar.vue'
import FilterConfigDialog from '../filters/FilterConfigDialog.vue'
import { QD_DASHBOARD_VIEW } from './context'
import DashboardChartItem from './DashboardChartItem.vue'
import DashboardGrid from './DashboardGrid.vue'
import DashboardMarkdownItem from './DashboardMarkdownItem.vue'
import DashboardPropertiesDialog from './DashboardPropertiesDialog.vue'
import ElementsPanel, { type DashboardElement } from './ElementsPanel.vue'
import RefreshMenu from './RefreshMenu.vue'

/** Minimal router surface for the optional URL state (vue-router is never imported). */
interface RouterLike {
  currentRoute: { value: { query: Record<string, unknown> } }
  replace(to: { query: Record<string, unknown> }): unknown
}

const props = withDefaults(
  defineProps<{
    dashboardId?: Id | null
    slug?: string | null
    /** Start in edit mode. */
    edit?: boolean
    /** Allow switching to edit mode. */
    editable?: boolean
    /** Keep the applied native filters in the `native_filters` query parameter (FR-NF-5). */
    syncUrl?: boolean
  }>(),
  { dashboardId: null, slug: null, edit: false, editable: true, syncUrl: true },
)
defineSlots<{
  /** Own buttons in the header, e.g. "Export PDF". */
  'header-actions'?: (props: { dashboard: Dashboard; editMode: boolean }) => unknown
  /** Own entries (`<q-item clickable>`) in the ⋮ menu of the header. */
  menu?: (props: { dashboard: Dashboard }) => unknown
  /** Own entries (`<q-item clickable>`) in the menu of every chart item. */
  'item-menu'?: (props: ChartItemMenuSlotProps) => unknown
}>()
const emit = defineEmits<{
  'open-chart': [Id]
  loaded: [Dashboard]
  saved: [Dashboard]
  'edit-change': [boolean]
  'leave-request': []
}>()
const { t } = useI18n()
const $q = useQuasar()
const options = useDashboardOptions()

// fixed for the component's lifetime; released (and freed) on unmount
const storeKey = String(props.dashboardId ?? props.slug ?? 'none')
const store = retainDashboardViewStore(storeKey)
provide(QD_DASHBOARD_VIEW, store)

const root = ref<HTMLElement | null>(null)
const filterBarOpen = ref(!$q.screen.lt.md)
const propertiesDialog = ref(false)
const filterDialog = ref(false)
const refreshing = ref(false)

const itemById = computed(() => new Map<string, DashboardItem>(store.items.map((i) => [i.id, i])))
const chartItemOf = (id: string): ChartDashboardItem | null => {
  const item = itemById.value.get(id)
  return item?.type === 'chart' ? item : null
}
const markdownItemOf = (id: string): MarkdownDashboardItem | null => {
  const item = itemById.value.get(id)
  return item?.type === 'markdown' ? item : null
}
const appliedFilterCount = computed(
  () =>
    Object.entries(store.filterApplied).filter(([id, v]) => {
      const f = store.nativeFilters.find((x) => x.id === id)
      return f && v !== null && !(Array.isArray(v) && v.length === 0) && v !== 'No filter'
    }).length,
)

// writing the applied filters to the URL (`syncUrl`) is no leaving
useDirtyGuard(() => store.dirty, {
  onLeaveRequest: () => emit('leave-request'),
  ignoreQueryKeys: ['native_filters'],
})

// ---- auto refresh (FR-REF): not while editing -------------------------------------------------
const autoRefresh = useAutoRefresh(
  () => (store.editMode ? 0 : store.refreshInterval),
  async () => {
    await store.refreshAll({ force: true, respectImmune: true })
  },
)

async function refreshNow(): Promise<void> {
  refreshing.value = true
  try {
    await store.refreshAll({ force: true })
    autoRefresh.restart()
  } finally {
    refreshing.value = false
  }
}

// ---- URL state (optional) ----------------------------------------------------------------------
/** The host router, if any (optional peer dependency). */
const routerRef = (getCurrentInstance()?.appContext.config.globalProperties.$router ??
  null) as RouterLike | null

function readUrlFilters(): FilterValues | undefined {
  const raw = routerRef?.currentRoute.value.query.native_filters
  if (typeof raw !== 'string') return undefined
  try {
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as FilterValues)
      : undefined
  } catch {
    return undefined
  }
}

watch(
  () => store.filterApplied,
  (applied) => {
    const r = routerRef
    if (!props.syncUrl || !r || !store.dashboard) return
    const query = { ...r.currentRoute.value.query }
    const json = JSON.stringify(applied)
    if (query.native_filters === json) return
    query.native_filters = json
    void r.replace({ query })
  },
  { deep: true },
)

// ---- loading / editing --------------------------------------------------------------------------
async function load(): Promise<void> {
  const id = props.dashboardId ?? props.slug
  if (id === null || id === undefined) return
  try {
    await store.load(id, { ...(props.syncUrl && { initialFilters: readUrlFilters() ?? {} }) })
    if (store.dashboard) emit('loaded', store.dashboard)
    if (props.edit && props.editable) enterEdit()
  } catch {
    // shown via store.loadError
  }
}

function enterEdit(): void {
  store.enterEdit()
  emit('edit-change', true)
}

function discard(): void {
  store.discardEdit()
  emit('edit-change', false)
}

async function save(): Promise<void> {
  try {
    const saved = await store.save()
    if (saved) {
      $q.notify({ type: 'positive', message: t('qd.dashboard.saved') })
      emit('saved', saved)
      emit('edit-change', false)
    }
  } catch (e) {
    $q.notify({
      type: 'negative',
      message: t('qd.errors.saveFailed', { message: errorMessage(e, t) }),
    })
  }
}

async function addChart(chartId: Id, at?: { x: number; y: number }): Promise<void> {
  try {
    const id = await store.addChart(chartId, at)
    if (id) void store.requestChart(id)
  } catch (e) {
    $q.notify({ type: 'negative', message: errorMessage(e, t) })
  }
}

function addMarkdown(at?: { x: number; y: number }): void {
  store.addMarkdown(t('qd.dashboard.markdown.defaultText'), at)
}

function onDrop(e: { x: number; y: number; data: string }): void {
  try {
    const element = JSON.parse(e.data) as DashboardElement
    if (element.type === 'chart') void addChart(element.chartId, { x: e.x, y: e.y })
    else addMarkdown({ x: e.x, y: e.y })
  } catch {
    // ignore foreign payloads
  }
}

function toggleFullscreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void root.value?.requestFullscreen?.()
}

/** Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z) in edit mode (FR-DB-3); text inputs keep their own undo. */
function onKeydown(e: KeyboardEvent): void {
  if (!store.editMode || !(e.ctrlKey || e.metaKey)) return
  const target = e.target as HTMLElement | null
  if (
    target &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
  )
    return
  const k = e.key.toLowerCase()
  if (k === 'z' && !e.shiftKey) {
    e.preventDefault()
    store.undo()
  } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
    e.preventDefault()
    store.redo()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  releaseDashboardViewStore(storeKey)
})

watch(() => [props.dashboardId, props.slug], load, { immediate: true })
</script>

<style lang="scss">
.qd-dashboard {
  min-height: 100%;
  // the fullscreen element has no page behind it: the browser default backdrop is black
  &:fullscreen {
    overflow: auto;
    padding: 16px;
    background: #fff;
  }
  .body--dark &:fullscreen {
    background: var(--q-dark-page, #121212);
  }
  &__title {
    max-width: 50%;
  }
  &__body {
    gap: 12px;
    align-items: flex-start;
  }
  &__filters {
    flex: 0 0 260px;
    position: sticky;
    top: 8px;
    max-height: calc(100vh - 120px);
    border: 1px solid var(--qd-border);
    border-radius: 4px;
    background: var(--qd-surface);
  }
  &__filters-toggle {
    flex: none;
  }
  &__main {
    min-width: 0;
  }
  &__elements {
    flex: 0 0 280px;
    position: sticky;
    top: 8px;
    height: calc(100vh - 120px);
    border: 1px solid var(--qd-border);
    border-radius: 4px;
    background: var(--qd-surface);
  }
}
.body--dark .qd-dashboard {
  &__filters,
  &__elements {
    border-color: var(--qd-border-dark);
    background: var(--qd-surface-dark);
  }
}
@media (max-width: 599px) {
  .qd-dashboard__body {
    flex-wrap: wrap;
  }
  .qd-dashboard__filters,
  .qd-dashboard__elements {
    flex: 1 1 100%;
    position: static;
    max-height: none;
    height: auto;
  }
}
</style>
