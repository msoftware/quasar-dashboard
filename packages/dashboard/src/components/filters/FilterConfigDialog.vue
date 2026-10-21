<template>
  <q-dialog
    :model-value="modelValue"
    persistent
    @update:model-value="emit('update:modelValue', $event)"
    @before-show="init"
  >
    <q-card class="qd-filter-config column no-wrap" data-testid="qd-filter-config">
      <q-card-section class="row items-center q-py-sm">
        <div class="text-h6 col">{{ t('qd.filters.manage') }}</div>
        <q-btn v-close-popup flat round icon="close" :aria-label="t('qd.common.close')" />
      </q-card-section>
      <q-separator />
      <div class="row no-wrap col qd-filter-config__body">
        <!-- list -->
        <div class="qd-filter-config__list column no-wrap">
          <q-list dense class="col" role="none" separator>
            <q-item
              v-for="(f, index) in filters"
              :key="f.id"
              clickable
              :active="index === selected"
              :data-testid="`qd-filter-config-item-${index}`"
              @click="selected = index"
            >
              <q-item-section>
                <q-item-label class="ellipsis">{{
                  f.name || t('qd.filters.newFilter')
                }}</q-item-label>
                <q-item-label caption>{{ t(`qd.filters.types.${f.filterType}`) }}</q-item-label>
              </q-item-section>
              <q-item-section side>
                <q-btn
                  flat
                  round
                  dense
                  size="sm"
                  icon="delete"
                  :aria-label="t('qd.common.remove')"
                  :data-testid="`qd-filter-config-remove-${index}`"
                  @click.stop="remove(index)"
                />
              </q-item-section>
            </q-item>
          </q-list>
          <q-btn
            flat
            no-caps
            color="primary"
            icon="add"
            :label="t('qd.filters.add')"
            data-testid="qd-filter-config-add"
            @click="add"
          />
        </div>
        <q-separator vertical />
        <!-- form -->
        <div v-if="current" class="col qd-filter-config__form q-pa-md column q-gutter-md">
          <q-input
            v-model="current.name"
            outlined
            dense
            :label="`${t('qd.filters.name')} *`"
            :error="!current.name.trim()"
            data-testid="qd-filter-config-name"
          />
          <q-select
            :model-value="current.filterType"
            outlined
            dense
            emit-value
            map-options
            :options="typeOptions"
            :label="`${t('qd.filters.type')} *`"
            data-testid="qd-filter-config-type"
            @update:model-value="changeType"
          />
          <q-select
            :model-value="current.targets[0]?.datasetId ?? null"
            outlined
            dense
            emit-value
            map-options
            :options="datasetOptions"
            :label="`${t('qd.filters.dataset')} *`"
            data-testid="qd-filter-config-dataset"
            @update:model-value="changeDataset"
          />
          <q-select
            v-if="needsColumn"
            :model-value="current.targets[0]?.column?.name ?? null"
            outlined
            dense
            emit-value
            map-options
            options-dense
            :options="columnOptions"
            :label="`${t('qd.filters.column')} *`"
            :error="!current.targets[0]?.column?.name"
            data-testid="qd-filter-config-column"
            @update:model-value="changeColumn"
          />
          <template v-if="current.filterType === 'filter_select'">
            <div class="row q-gutter-md">
              <q-toggle
                v-model="current.controlValues.multiSelect"
                :label="t('qd.filters.multiSelect')"
                data-testid="qd-filter-config-multi"
              />
              <q-toggle
                v-model="current.controlValues.defaultToFirstItem"
                :label="t('qd.filters.defaultToFirstItem')"
              />
              <q-toggle
                v-model="current.controlValues.sortAscending"
                :label="t('qd.filters.sortAscending')"
              />
              <q-toggle
                v-model="current.controlValues.inverseSelection"
                :label="t('qd.filters.inverseSelection')"
              />
            </div>
            <q-select
              :model-value="current.cascadeParentIds[0] ?? null"
              outlined
              dense
              emit-value
              map-options
              clearable
              :options="parentOptions"
              :label="t('qd.filters.parent')"
              data-testid="qd-filter-config-parent"
              @update:model-value="
                (v: string | null) => current && (current.cascadeParentIds = v ? [v] : [])
              "
            />
          </template>
          <div v-if="readyForDefault">
            <div class="text-caption q-mb-xs">{{ t('qd.filters.defaultValue') }}</div>
            <native-filter-control
              :key="`${current.id}-${current.filterType}-${current.targets[0]?.column?.name}`"
              :filter="current"
              :value="current.defaultDataMask.filterState.value"
              :all="filters"
              :values="defaults"
              @update="(v) => current && (current.defaultDataMask = { filterState: { value: v } })"
            />
          </div>
          <q-toggle
            v-model="current.controlValues.enableEmptyFilter"
            :label="t('qd.filters.required')"
            data-testid="qd-filter-config-required"
          />
          <q-input
            v-model="description"
            outlined
            dense
            autogrow
            :label="t('qd.filters.description')"
          />

          <div>
            <div class="text-subtitle2">{{ t('qd.filters.scope') }}</div>
            <div class="text-caption qd-muted q-mb-xs">{{ t('qd.filters.scopeHint') }}</div>
            <q-option-group
              :model-value="inScope"
              type="checkbox"
              dense
              :options="scopeOptions"
              data-testid="qd-filter-config-scope"
              @update:model-value="setScope"
            />
          </div>
        </div>
        <div v-else class="col flex flex-center q-pa-lg qd-muted">
          {{ t('qd.filters.noFilters') }}
        </div>
      </div>
      <q-separator />
      <q-card-actions align="right">
        <q-btn v-close-popup flat no-caps :label="t('qd.common.cancel')" />
        <q-btn
          unelevated
          no-caps
          color="primary"
          :label="t('qd.common.save')"
          :disable="!valid"
          :loading="saving"
          data-testid="qd-filter-config-save"
          @click="save"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { useDashboardApi } from '../../composables/useDashboardApi'
import { useDatasetStore } from '../../stores/datasets'
import type { DatasetListItem, Id, NativeFilter, NativeFilterType } from '../../types/domain'
import { clone } from '../../utils/clone'
import { nativeFilterId } from '../../utils/id'
import { canCascadeFrom, defaultFilterValues } from '../../utils/native-filters'
import { errorMessage } from '../common/error-message'
import { useDashboardView } from '../dashboard/context'
import NativeFilterControl from './NativeFilterControl.vue'

const TYPES: NativeFilterType[] = [
  'filter_select',
  'filter_range',
  'filter_time',
  'filter_timegrain',
  'filter_timecolumn',
]

defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [boolean] }>()
const { t } = useI18n()
const $q = useQuasar()
const api = useDashboardApi()
const datasets = useDatasetStore()
const store = useDashboardView()

const filters = ref<NativeFilter[]>([])
const selected = ref(0)
const datasetList = shallowRef<DatasetListItem[]>([])
const saving = ref(false)

const current = computed(() => filters.value[selected.value] ?? null)
const needsColumn = computed(
  () =>
    current.value?.filterType === 'filter_select' || current.value?.filterType === 'filter_range',
)
const currentDataset = computed(() => datasets.get(current.value?.targets[0]?.datasetId))
const readyForDefault = computed(() =>
  Boolean(current.value && (!needsColumn.value || current.value.targets[0]?.column?.name)),
)
const defaults = computed(() => defaultFilterValues(filters.value))
const description = computed({
  get: () => current.value?.description ?? '',
  set: (v: string) => {
    if (!current.value) return
    if (v.trim()) current.value.description = v
    else delete current.value.description
  },
})

const typeOptions = computed(() =>
  TYPES.map((v) => ({ value: v, label: t(`qd.filters.types.${v}`) })),
)
const datasetOptions = computed(() =>
  datasetList.value.map((d) => ({ value: d.id, label: d.table_name })),
)
const columnOptions = computed(() =>
  (currentDataset.value?.columns ?? [])
    .filter(
      (c) => c.filterable && (current.value?.filterType !== 'filter_range' || c.type_generic === 0),
    )
    .map((c) => ({ value: c.column_name, label: c.verbose_name ?? c.column_name })),
)
/** Only parents whose column exists in this filter's dataset (otherwise its values stay empty). */
const parentOptions = computed(() => {
  const child = current.value
  if (!child) return []
  return filters.value
    .filter((f) => canCascadeFrom(f, child, currentDataset.value))
    .map((f) => ({ value: f.id, label: f.name }))
})
const chartsInDashboard = computed(() =>
  store.chartItems.map((i) => store.charts.get(i.chartId)).filter((c) => c !== undefined),
)
const scopeOptions = computed(() =>
  chartsInDashboard.value.map((c) => ({ value: c.id, label: c.slice_name })),
)
const inScope = computed(() =>
  chartsInDashboard.value
    .map((c) => c.id)
    .filter((id) => !current.value?.scope.excluded.includes(id)),
)
const valid = computed(() =>
  filters.value.every(
    (f) =>
      f.name.trim() &&
      f.targets[0]?.datasetId &&
      (!(f.filterType === 'filter_select' || f.filterType === 'filter_range') ||
        f.targets[0]?.column?.name),
  ),
)

async function init(): Promise<void> {
  filters.value = clone(store.nativeFilters)
  selected.value = 0
  try {
    datasetList.value = (
      await api.datasets.list({
        page_size: 100,
        order_column: 'table_name',
        order_direction: 'asc',
      })
    ).result
  } catch {
    datasetList.value = []
  }
  for (const f of filters.value) {
    const id = f.targets[0]?.datasetId
    if (id) void datasets.fetchOne(id).catch(() => null)
  }
}

function add(): void {
  const firstChart = chartsInDashboard.value[0]
  const datasetId = firstChart?.datasource_id ?? datasetList.value[0]?.id ?? 1
  filters.value.push({
    id: nativeFilterId(),
    name: t('qd.filters.newFilter'),
    filterType: 'filter_select',
    targets: [{ datasetId }],
    controlValues: { multiSelect: true, sortAscending: true, enableEmptyFilter: false },
    defaultDataMask: { filterState: { value: null } },
    cascadeParentIds: [],
    scope: { rootPath: ['ROOT_ID'], excluded: [] },
  })
  selected.value = filters.value.length - 1
  void datasets.fetchOne(datasetId).catch(() => null)
}

function remove(index: number): void {
  const [removed] = filters.value.splice(index, 1)
  if (removed)
    for (const f of filters.value)
      f.cascadeParentIds = f.cascadeParentIds.filter((id) => id !== removed.id)
  selected.value = Math.max(0, Math.min(selected.value, filters.value.length - 1))
}

function changeType(type: NativeFilterType): void {
  const f = current.value
  if (!f) return
  f.filterType = type
  f.defaultDataMask = { filterState: { value: type === 'filter_time' ? 'No filter' : null } }
  const target = f.targets[0]
  if (target && !(type === 'filter_select' || type === 'filter_range')) delete target.column
  if (type !== 'filter_select') f.cascadeParentIds = []
}

function changeDataset(id: Id): void {
  const f = current.value
  if (!f) return
  f.targets = [{ datasetId: id }]
  f.defaultDataMask = {
    filterState: { value: f.filterType === 'filter_time' ? 'No filter' : null },
  }
  void datasets.fetchOne(id).catch(() => null)
}

function changeColumn(name: string): void {
  const f = current.value
  const target = f?.targets[0]
  if (!f || !target) return
  f.targets = [{ datasetId: target.datasetId, column: { name } }]
  f.defaultDataMask = { filterState: { value: null } }
}

/** Unchecked charts are stored as `scope.excluded` (new charts are in scope by default). */
function setScope(ids: Id[]): void {
  if (!current.value) return
  current.value.scope = {
    rootPath: ['ROOT_ID'],
    excluded: chartsInDashboard.value.map((c) => c.id).filter((id) => !ids.includes(id)),
  }
}

async function save(): Promise<void> {
  saving.value = true
  try {
    const toSave = clone(filters.value)
    // drop parents that cannot restrict the child (e.g. after changing the child's dataset);
    // while the child's dataset is not loaded, its parents are kept
    for (const f of toSave) {
      const childDataset = datasets.get(f.targets[0]?.datasetId)
      if (!childDataset) continue
      f.cascadeParentIds = f.cascadeParentIds.filter((id) => {
        const parent = toSave.find((p) => p.id === id)
        return parent !== undefined && canCascadeFrom(parent, f, childDataset)
      })
    }
    await store.saveFilters(toSave)
    $q.notify({ type: 'positive', message: t('qd.filters.saved') })
    emit('update:modelValue', false)
  } catch (e) {
    $q.notify({
      type: 'negative',
      message: t('qd.errors.saveFailed', { message: errorMessage(e, t) }),
    })
  } finally {
    saving.value = false
  }
}
</script>

<style lang="scss">
.qd-filter-config {
  width: 980px;
  max-width: 96vw;
  height: 80vh;
  &__body {
    min-height: 0;
  }
  &__list {
    width: 260px;
    flex: none;
    overflow-y: auto;
  }
  &__form {
    overflow-y: auto;
    flex-wrap: nowrap;
  }
}
</style>
