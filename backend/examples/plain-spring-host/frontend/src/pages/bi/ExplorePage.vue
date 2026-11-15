<template>
  <q-page padding class="app-explore">
    <qd-chart-builder :chart-id="chartId" :dataset-id="datasetId" @saved="onSaved" />
  </q-page>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { QdChartBuilder, type Chart } from '@jentsch/quasar-dashboard'

const route = useRoute()
const router = useRouter()
const toId = (v: unknown) => (typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : null)
const chartId = computed(() => toId(route.query.chart))
const datasetId = computed(() => toId(route.query.dataset))

/** After saving a new chart the URL points to it. */
function onSaved(chart: Chart): void {
  if (chart.id !== chartId.value)
    void router.replace({ name: 'explore', query: { chart: chart.id } })
}
</script>

<style lang="scss">
// the builder needs a fixed height: the height of the header is subtracted
.app-explore {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 50px);
  .qd-chart-builder {
    flex: 1 1 auto;
  }
}
</style>
