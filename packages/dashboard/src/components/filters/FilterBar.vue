<template>
  <div
    class="qd-filter-bar column no-wrap"
    data-testid="qd-filter-bar"
    role="region"
    :aria-label="t('qd.dashboard.filterBar.title')"
  >
    <div class="row items-center no-wrap q-px-sm q-py-xs">
      <q-icon name="filter_alt" class="q-mr-xs" />
      <div class="col text-subtitle2">{{ t('qd.dashboard.filterBar.title') }}</div>
      <q-btn
        v-if="store.editMode"
        flat
        dense
        round
        icon="settings"
        :aria-label="t('qd.filters.manage')"
        data-testid="qd-filter-manage"
        @click="emit('manage')"
      >
        <q-tooltip>{{ t('qd.filters.manage') }}</q-tooltip>
      </q-btn>
      <q-btn
        flat
        dense
        round
        icon="chevron_left"
        :aria-label="t('qd.dashboard.filterBar.collapse')"
        data-testid="qd-filter-collapse"
        @click="emit('collapse')"
      />
    </div>
    <q-separator />
    <div class="col qd-filter-bar__body q-pa-sm column q-gutter-md">
      <qd-empty-state
        v-if="store.nativeFilters.length === 0"
        icon="filter_alt_off"
        :title="t('qd.filters.noFilters')"
        :hint="t('qd.filters.noFiltersHint')"
        testid="qd-filter-empty"
      />
      <native-filter-control
        v-for="f in store.nativeFilters"
        :key="f.id"
        :filter="f"
        :value="store.filterDraft[f.id] ?? null"
        :all="store.nativeFilters"
        :values="store.filterDraft"
        @update="(v) => store.setFilterDraft(f.id, v)"
      />
    </div>
    <template v-if="store.nativeFilters.length > 0">
      <q-separator />
      <div class="q-pa-sm column q-gutter-xs">
        <div
          v-if="store.filtersPending"
          class="text-caption text-warning"
          role="status"
          data-testid="qd-filter-pending"
        >
          {{ t('qd.filters.pending') }}
        </div>
        <q-btn
          unelevated
          no-caps
          color="primary"
          icon="check"
          :label="t('qd.filters.apply')"
          :disable="!store.filtersPending"
          data-testid="qd-filter-apply"
          @click="store.applyFilters()"
        />
        <q-btn
          flat
          no-caps
          color="primary"
          icon="restart_alt"
          :label="t('qd.filters.resetAll')"
          data-testid="qd-filter-reset"
          @click="store.resetFilters()"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import QdEmptyState from '../common/QdEmptyState.vue'
import { useDashboardView } from '../dashboard/context'
import NativeFilterControl from './NativeFilterControl.vue'

const emit = defineEmits<{ manage: []; collapse: [] }>()
const { t } = useI18n()
const store = useDashboardView()
</script>

<style lang="scss">
.qd-filter-bar {
  height: 100%;
  min-height: 0;
  &__body {
    overflow-y: auto;
    min-height: 0;
    flex-wrap: nowrap;
  }
}
</style>
