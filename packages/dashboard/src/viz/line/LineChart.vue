<template>
  <div class="qd-echart-viz" data-testid="qd-viz-line">
    <qd-e-chart :option="option" :label="t('qd.explore.viz.line.name')" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Dataset } from '../../types/domain'
import type { QueryResult } from '../../types/query'
import type { LineParams } from '../../types/viz'
import { useVizContext } from '../../composables/useVizContext'
import QdEChart from '../../components/common/QdEChart.vue'
import { transformLineProps } from './transformProps'

const props = defineProps<{
  params: LineParams
  results: QueryResult[]
  width?: number
  height?: number
  dataset?: Dataset | null
}>()
const { context, t } = useVizContext(() => props.dataset)
const option = computed(() => transformLineProps(props.params, props.results, context.value))
</script>
