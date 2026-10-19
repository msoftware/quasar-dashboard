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
const { context, t } = useVizContext(() => props.dataset)
/**
 * Narrow items: legend below the pie so it does not overlap the slices. Outside labels need
 * extra room next to a side legend.
 */
const SIDE_LEGEND_MIN_WIDTH = 480
const SIDE_LEGEND_WITH_LABELS_MIN_WIDTH = 760
const effective = computed<PieParams>(() => {
  const width = props.width ?? 0
  const side = props.params.legend_position === 'left' || props.params.legend_position === 'right'
  const min =
    props.params.label_type === 'none' ? SIDE_LEGEND_MIN_WIDTH : SIDE_LEGEND_WITH_LABELS_MIN_WIDTH
  return width > 0 && width < min && side
    ? { ...props.params, legend_position: 'bottom' }
    : props.params
})
const option = computed(() =>
  transformPieProps(effective.value, props.results, context.value, props.width),
)
</script>
