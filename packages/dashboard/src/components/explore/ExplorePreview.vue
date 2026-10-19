<template>
  <div class="qd-explore-preview column no-wrap full-height" data-testid="qd-explore-preview">
    <div class="row items-center q-pa-sm q-gutter-sm">
      <q-btn
        unelevated
        no-caps
        icon="play_arrow"
        :color="store.stale && store.canRun ? 'warning' : 'primary'"
        :text-color="store.stale && store.canRun ? 'black' : 'white'"
        :label="t('qd.explore.run')"
        :title="t('qd.explore.runShortcut')"
        :disable="!store.canRun"
        :loading="store.status === 'loading'"
        data-testid="qd-run"
        @click="store.run()"
      />
      <span class="text-caption qd-muted">{{ t('qd.explore.runShortcut') }}</span>
    </div>
    <q-banner
      v-if="store.errors.length > 0"
      dense
      class="qd-explore-preview__notice"
      data-testid="qd-validation-notice"
    >
      {{ t('qd.explore.fixErrors') }}
    </q-banner>
    <q-banner
      v-else-if="store.stale"
      dense
      class="qd-explore-preview__notice qd-explore-preview__notice--stale"
      data-testid="qd-stale"
    >
      {{ t('qd.explore.stale') }}
    </q-banner>
    <div class="col qd-explore-preview__chart q-pa-sm">
      <qd-chart-renderer
        :params="renderParams"
        :results="store.results"
        :status="store.status"
        :error="store.error"
        :stale="store.stale"
        :dataset="store.dataset"
        :title="store.sliceName"
        @retry="store.run()"
      >
        <template #placeholder>
          <div class="flex flex-center full-height text-body2 qd-muted" data-testid="qd-not-run">
            {{ t('qd.explore.notRun') }}
          </div>
        </template>
      </qd-chart-renderer>
    </div>
    <q-separator />
    <div class="qd-explore-preview__results">
      <result-pane />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useExploreStore } from '../../stores/explore'
import type { ChartParams } from '../../types/viz'
import QdChartRenderer from './QdChartRenderer.vue'
import ResultPane from './ResultPane.vue'

const { t } = useI18n()
const store = useExploreStore()

/** Data of the last run; "customize" controls apply immediately without a request (FR-EX-8). */
const renderParams = computed<ChartParams | null>(() => {
  const last = store.lastRunParams
  if (!last) return null
  const custom = Object.fromEntries([...store.customizeControls].map((k) => [k, store.params[k]]))
  return { ...last, ...custom, viz_type: last.viz_type } as ChartParams
})
</script>

<style lang="scss">
.qd-explore-preview {
  min-height: 0;
  &__chart {
    min-height: 260px;
  }
  &__results {
    height: 38%;
    min-height: 180px;
  }
  &__notice {
    margin: 0 8px;
    background: color-mix(in srgb, var(--q-negative) 12%, transparent);
    &--stale {
      background: color-mix(in srgb, var(--q-warning) 22%, transparent);
    }
  }
}
</style>
