<template>
  <div class="qd-echart-viz" data-testid="qd-viz-pie">
    <qd-e-chart :option="option" :label="t('qd.explore.viz.pie.name')" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Dataset } from '../../types/domain'
import type { QueryResult } from '../../types/query'
import type { PieParams } from '../../types/viz'
import { useVizContext } from '../../composables/useVizContext'
import QdEChart from '../../components/common/QdEChart.vue'
import { transformPieProps } from './transformProps'

const props = defineProps<{
  params: PieParams
  results: QueryResult[]
  width?: number
  height?: number
  dataset?: Dataset | null
}>()
const { context, t } = useVizContext()
/** Narrow items: legend below the pie so it does not overlap the slices. */
const effective = computed<PieParams>(() => {
  const width = props.width ?? 0
  const side = props.params.legend_position === 'left' || props.params.legend_position === 'right'
  return width > 0 && width < 480 && side
    ? { ...props.params, legend_position: 'bottom' }
    : props.params
})
const option = computed(() => transformPieProps(effective.value, props.results, context.value))
</script>
