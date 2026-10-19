<template>
  <div class="qd-echart-viz" data-testid="qd-viz-heatmap">
    <qd-e-chart :option="option" :label="t('qd.explore.viz.heatmap.name')" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Dataset } from '../../types/domain'
import type { QueryResult } from '../../types/query'
import type { HeatmapParams } from '../../types/viz'
import { useVizContext } from '../../composables/useVizContext'
import QdEChart from '../../components/common/QdEChart.vue'
import { transformHeatmapProps } from './transformProps'

const props = defineProps<{
  params: HeatmapParams
  results: QueryResult[]
  width?: number
  height?: number
  dataset?: Dataset | null
}>()
const { context, t } = useVizContext(() => props.dataset)
const option = computed(() => transformHeatmapProps(props.params, props.results, context.value))
</script>
