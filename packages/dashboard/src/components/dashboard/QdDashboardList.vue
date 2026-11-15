<template>
  <div class="qd-dashboard-list qd-page-stack" data-testid="qd-dashboard-list">
    <div class="row items-center q-col-gutter-sm">
      <div class="col-12 col-md-4">
        <q-input
          v-model="search"
          dense
          outlined
          clearable
          debounce="300"
          :placeholder="t('qd.dashboard.searchPlaceholder')"
          :aria-label="t('qd.dashboard.searchPlaceholder')"
          data-testid="qd-dashboard-search"
        >
          <template #prepend><q-icon name="search" /></template>
        </q-input>
      </div>
      <div class="col-auto">
        <q-toggle
          v-model="publishedOnly"
          :label="t('qd.dashboard.publishedFilter')"
          data-testid="qd-dashboard-published-filter"
        />
      </div>
      <div class="col-6 col-md-2">
        <q-select
          v-model="sort"
          dense
          outlined
          emit-value
          map-options
          :options="sortOptions"
          :label="t('qd.common.sortBy')"
          data-testid="qd-dashboard-sort"
        />
      </div>
      <q-space />
      <div class="col-auto row items-center q-gutter-sm">
        <q-btn-toggle
          v-model="view"
          dense
          unelevated
          toggle-color="primary"
          :options="[
            {
              value: 'cards',
              icon: 'grid_view',
              attrs: {
                'aria-label': t('qd.dashboard.cardView'),
                'data-testid': 'qd-dashboard-view-cards',
              },
            },
            {
              value: 'list',
              icon: 'view_list',
              attrs: {
                'aria-label': t('qd.dashboard.listView'),
                'data-testid': 'qd-dashboard-view-list',
              },
            },
          ]"
        />
        <q-btn
          v-if="!readonly"
          unelevated
          no-caps
          color="primary"
          icon="add"
          :label="t('qd.dashboard.new')"
          data-testid="qd-dashboard-new"
          @click="createDialog = true"
        />
      </div>
    </div>

    <q-banner v-if="store.error" class="bg-negative text-white" rounded data-testid="qd-list-error">
      {{ errorMessage(store.error, t) }}
      <template #action>
        <q-btn flat color="white" no-caps :label="t('qd.common.retry')" @click="load" />
      </template>
    </q-banner>

    <qd-list-skeleton v-if="store.loading && store.list.length === 0" />
    <qd-empty-state
      v-else-if="!store.loading && store.list.length === 0 && !store.error && filtered"
      icon="search_off"
      action-icon="filter_alt_off"
      :title="t('qd.dashboard.noMatch')"
      :hint="t('qd.dashboard.noMatchHint')"
      :action-label="t('qd.common.reset')"
      @action="resetFilters"
    />
    <qd-empty-state
      v-else-if="!store.loading && store.list.length === 0 && !store.error"
      icon="dashboard"
      :title="t('qd.dashboard.empty')"
      :hint="t('qd.dashboard.emptyHint')"
      :action-label="readonly ? undefined : t('qd.dashboard.createFirst')"
      @action="createDialog = true"
    />

    <template v-else>
      <div v-if="view === 'cards'" class="row q-col-gutter-md" data-testid="qd-dashboard-cards">
        <div v-for="d in store.list" :key="d.id" class="col-12 col-sm-6 col-lg-4">
          <q-card
            flat
            bordered
            class="qd-dashboard-card full-height column"
            :data-testid="`qd-dashboard-card-${d.id}`"
          >
            <q-card-section class="col">
              <div class="row items-start no-wrap">
                <a
                  href="#"
                  class="qd-link text-h6 col ellipsis-2-lines"
                  data-testid="qd-dashboard-link"
                  @click.prevent="emit('open', ref_(d))"
                >
                  {{ d.dashboard_title }}
                </a>
                <q-badge
                  :color="d.published ? 'green-9' : 'grey-7'"
                  :label="d.published ? t('qd.dashboard.published') : t('qd.dashboard.draft')"
                  class="q-ml-sm"
                />
              </div>
              <div v-if="d.description" class="text-body2 qd-muted q-mt-xs ellipsis-2-lines">
                {{ d.description }}
              </div>
              <div class="text-caption qd-muted q-mt-sm">
                {{ t('qd.common.changedOn') }}: {{ fmt.date(d.changed_on, '%Y-%m-%d %H:%M') }} ·
                {{ t('qd.common.chartCount', d.charts.length) }}
              </div>
            </q-card-section>
            <q-separator />
            <q-card-actions>
              <dashboard-actions
                :dashboard="d"
                :readonly="readonly"
                @open="emit('open', ref_(d))"
                @edit="emit('edit', ref_(d))"
                @duplicate="duplicate(d)"
                @remove="confirmDelete(d)"
                @toggle="togglePublished(d)"
              />
              <!-- host extension: own actions per dashboard -->
              <slot name="actions" :dashboard="d" />
            </q-card-actions>
          </q-card>
        </div>
      </div>
      <q-table
        v-else
        flat
        bordered
        row-key="id"
        :rows="store.list"
        :columns="columns"
        :loading="store.loading"
        hide-pagination
        :pagination="{ rowsPerPage: 0 }"
        data-testid="qd-dashboard-table"
      >
        <template #body-cell-dashboard_title="scope">
          <q-td :props="scope">
            <a
              href="#"
              class="qd-link text-weight-medium"
              data-testid="qd-dashboard-link"
              @click.prevent="emit('open', ref_(scope.row))"
            >
              {{ scope.row.dashboard_title }}
            </a>
          </q-td>
        </template>
        <template #body-cell-published="scope">
          <q-td :props="scope">
            <q-badge
              :color="scope.row.published ? 'green-9' : 'grey-7'"
              :label="scope.row.published ? t('qd.dashboard.published') : t('qd.dashboard.draft')"
            />
          </q-td>
        </template>
        <template #body-cell-actions="scope">
          <q-td :props="scope" auto-width>
            <dashboard-actions
              :dashboard="scope.row"
              :readonly="readonly"
              @open="emit('open', ref_(scope.row))"
              @edit="emit('edit', ref_(scope.row))"
              @duplicate="duplicate(scope.row)"
              @remove="confirmDelete(scope.row)"
              @toggle="togglePublished(scope.row)"
            />
            <slot name="actions" :dashboard="scope.row" />
          </q-td>
        </template>
      </q-table>

      <div v-if="pages > 1" class="row justify-center">
        <q-pagination
          v-model="page"
          :max="pages"
          direction-links
          boundary-links
          data-testid="qd-dashboard-pagination"
        />
      </div>
    </template>

    <create-dashboard-dialog v-if="!readonly" v-model="createDialog" @created="onCreated" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useQuasar, type QTableProps } from 'quasar'
import { useI18n } from 'vue-i18n'
import { useFormat } from '../../composables/useFormat'
import { useDashboardStore } from '../../stores/dashboards'
import type { ListFilter, ListQuery } from '../../types/api'
import type { Dashboard, DashboardListItem, DashboardRef } from '../../types/domain'
import QdEmptyState from '../common/QdEmptyState.vue'
import QdListSkeleton from '../common/QdListSkeleton.vue'
import { errorMessage } from '../common/error-message'
import CreateDashboardDialog from './CreateDashboardDialog.vue'
import DashboardActions from './DashboardActions.vue'

const VIEW_KEY = 'qd-dashboard-list-view'

const props = withDefaults(
  defineProps<{
    pageSize?: number
    /**
     * For users who may not change dashboards: no "New dashboard", and per dashboard only "open"
     * (no edit, duplicate, publish, delete). Hides the controls only; the backend enforces the
     * rights.
     */
    readonly?: boolean
  }>(),
  { pageSize: 12, readonly: false },
)
defineSlots<{
  /** Own buttons per dashboard (cards and table, after the built-in actions). */
  actions?: (props: { dashboard: DashboardListItem }) => unknown
}>()
const emit = defineEmits<{ open: [DashboardRef]; edit: [DashboardRef]; created: [Dashboard] }>()
const { t } = useI18n()
const $q = useQuasar()
const store = useDashboardStore()
const fmt = useFormat()

const search = ref<string | null>('')
const publishedOnly = ref(false)
/** Search or filter active: an empty list means "nothing found", not "no dashboards yet". */
const filtered = computed(() => !!search.value || publishedOnly.value)

function resetFilters(): void {
  search.value = ''
  publishedOnly.value = false
}
const sort = ref<'changed' | 'title'>('changed')
const page = ref(1)
const createDialog = ref(false)
const view = ref<'cards' | 'list'>(readView())

const ref_ = (d: DashboardListItem): DashboardRef => ({ id: d.id, slug: d.slug })
const pages = computed(() => Math.max(1, Math.ceil(store.count / props.pageSize)))
const sortOptions = computed(() => [
  { value: 'changed', label: t('qd.dashboard.sort.changed') },
  { value: 'title', label: t('qd.dashboard.sort.title') },
])
const columns = computed<QTableProps['columns']>(() => [
  { name: 'dashboard_title', label: t('qd.common.title'), field: 'dashboard_title', align: 'left' },
  { name: 'published', label: t('qd.dashboard.published'), field: 'published', align: 'left' },
  {
    name: 'charts',
    label: t('qd.common.chart'),
    field: (d: DashboardListItem) => d.charts.length,
    align: 'right',
  },
  {
    name: 'changed_on',
    label: t('qd.common.changedOn'),
    field: 'changed_on',
    align: 'left',
    format: (v: string) => fmt.date(v, '%Y-%m-%d %H:%M'),
  },
  { name: 'actions', label: t('qd.common.actions'), field: 'id', align: 'right' },
])

function readView(): 'cards' | 'list' {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'cards'
  } catch {
    return 'cards'
  }
}

function query(): ListQuery {
  const filters: ListFilter[] = []
  const term = (search.value ?? '').trim()
  if (term) filters.push({ col: 'dashboard_title', opr: 'ct', value: term })
  if (publishedOnly.value) filters.push({ col: 'published', opr: 'eq', value: true })
  return {
    ...(filters.length > 0 && { filters }),
    order_column: sort.value === 'title' ? 'dashboard_title' : 'changed_on',
    order_direction: sort.value === 'title' ? 'asc' : 'desc',
    page: page.value - 1,
    page_size: props.pageSize,
  }
}

function load(): void {
  void store.fetchList(query()).catch(() => undefined)
}

function onCreated(d: Dashboard): void {
  $q.notify({ type: 'positive', message: t('qd.dashboard.created', { name: d.dashboard_title }) })
  emit('created', d)
  load()
}

async function duplicate(d: DashboardListItem): Promise<void> {
  try {
    const copy = await store.duplicate(d.id, t('qd.common.copyOf', { name: d.dashboard_title }))
    $q.notify({
      type: 'positive',
      message: t('qd.dashboard.duplicated', { name: copy.dashboard_title }),
    })
    load()
  } catch (e) {
    $q.notify({
      type: 'negative',
      message: t('qd.errors.saveFailed', { message: errorMessage(e, t) }),
    })
  }
}

function confirmDelete(d: DashboardListItem): void {
  $q.dialog({
    title: t('qd.dashboard.deleteTitle'),
    message: t('qd.dashboard.deleteConfirm', { name: d.dashboard_title }),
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
      await store.remove(d.id)
      $q.notify({
        type: 'positive',
        message: t('qd.dashboard.deleted', { name: d.dashboard_title }),
      })
      load()
    } catch (e) {
      $q.notify({
        type: 'negative',
        message: t('qd.errors.deleteFailed', { message: errorMessage(e, t) }),
      })
    }
  })
}

async function togglePublished(d: DashboardListItem): Promise<void> {
  try {
    await store.togglePublished(d.id)
  } catch (e) {
    $q.notify({
      type: 'negative',
      message: t('qd.errors.saveFailed', { message: errorMessage(e, t) }),
    })
  }
}

watch([search, publishedOnly, sort], () => {
  if (page.value !== 1) page.value = 1
  else load()
})
watch(page, load)
watch(view, (v) => {
  try {
    localStorage.setItem(VIEW_KEY, v)
  } catch {
    // ignore
  }
})
onMounted(load)
</script>
