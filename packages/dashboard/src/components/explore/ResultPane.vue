<template>
  <div class="qd-result-pane column no-wrap" data-testid="qd-result-pane">
    <!-- the meta info wraps below the tabs in a narrow preview instead of covering them -->
    <div class="row items-center">
      <q-tabs
        v-model="tab"
        dense
        no-caps
        inline-label
        active-color="primary"
        indicator-color="primary"
        class="col-auto"
      >
        <q-tab
          name="results"
          icon="table_rows"
          :label="t('qd.explore.result.results')"
          data-testid="qd-result-tab-results"
        />
        <q-tab
          name="query"
          icon="code"
          :label="t('qd.explore.result.query')"
          data-testid="qd-result-tab-query"
        />
        <q-tab
          name="samples"
          icon="dataset"
          :label="t('qd.explore.result.samples')"
          data-testid="qd-result-tab-samples"
        />
      </q-tabs>
      <div class="qd-result-pane__meta text-caption q-px-sm" data-testid="qd-result-meta">
        <span v-if="rowcount !== null" data-testid="qd-result-rowcount">{{
          t('qd.explore.result.rowcount', { count: rowcount })
        }}</span>
        <span v-if="store.durationMs !== null">
          · {{ t('qd.explore.result.duration', { ms: store.durationMs }) }}</span
        >
      </div>
    </div>
    <q-separator />
    <div class="col qd-result-pane__body">
      <qd-result-table
        v-if="tab === 'results'"
        :result="store.results[0] ?? null"
        :loading="store.status === 'loading'"
        :number-format="numberFormat"
        max-height="100%"
      />
      <div v-else-if="tab === 'query'" class="q-pa-sm">
        <qd-loading-overlay v-if="loading" />
        <pre class="qd-result-pane__sql" data-testid="qd-result-query">{{
          store.queryText ?? ''
        }}</pre>
      </div>
      <qd-result-table v-else :result="store.samples" :loading="loading" max-height="100%" />
    </div>
  </div>
</template>

<script setup lang="ts">
import QdLoadingOverlay from '../common/QdLoadingOverlay.vue'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useExploreStore } from '../../stores/explore'
import QdResultTable from '../common/QdResultTable.vue'

const { t } = useI18n()
const store = useExploreStore()
const tab = ref<'results' | 'query' | 'samples'>('results')
const loading = ref(false)

const rowcount = computed(() => store.results[0]?.rowcount ?? null)
const numberFormat = computed(() => String(store.params.number_format ?? 'SMART_NUMBER'))

/** Query text (`result_type: 'query'`) and samples are loaded when their tab is opened. */
watch(tab, async (value) => {
  loading.value = true
  try {
    if (value === 'query') await store.fetchQuery()
    if (value === 'samples') await store.fetchSamples()
  } catch {
    // errors are visible in the chart preview
  } finally {
    loading.value = false
  }
})
</script>

<style lang="scss">
.qd-result-pane {
  height: 100%;
  min-height: 0;
  &__meta {
    margin-left: auto;
    white-space: nowrap;
    opacity: 0.8;
  }
  &__body {
    position: relative;
    min-height: 0;
    overflow: auto;
  }
  &__sql {
    margin: 0;
    font-size: 12px;
    white-space: pre-wrap;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
}
</style>
