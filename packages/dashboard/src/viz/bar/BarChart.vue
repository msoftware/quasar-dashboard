<template>
  <div class="qd-echart-viz" data-testid="qd-viz-bar">
    <qd-e-chart :option="option" :label="t('qd.explore.viz.bar.name')" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Dataset } from '../../types/domain'
import type { QueryResult } from '../../types/query'
import type { BarParams } from '../../types/viz'
import { useVizContext } from '../../composables/useVizContext'
import QdEChart from '../../components/common/QdEChart.vue'
import { transformBarProps } from './transformProps'

const props = defineProps<{
  params: BarParams
  results: QueryResult[]
  width?: number
  height?: number
  dataset?: Dataset | null
}>()
const { context, t } = useVizContext(() => props.dataset)
const option = computed(() => transformBarProps(props.params, props.results, context.value))
</script>
