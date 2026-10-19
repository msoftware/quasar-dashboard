<template>
  <div class="qd-big-number column no-wrap" data-testid="qd-viz-big_number">
    <div class="qd-big-number__value-row col-auto column items-center justify-center">
      <div class="qd-big-number__value" :style="{ fontSize }" data-testid="qd-big-number-value">
        {{ vm.formatted }}
      </div>
      <div v-if="vm.subheader" class="qd-big-number__subheader text-body2">{{ vm.subheader }}</div>
      <div
        v-if="params.show_trend"
        class="qd-big-number__change text-body2"
        :class="`qd-big-number__change--${vm.sentiment}`"
        data-testid="qd-big-number-change"
      >
        <template v-if="vm.changeFormatted">
          <q-icon :name="(vm.change ?? 0) >= 0 ? 'arrow_upward' : 'arrow_downward'" size="16px" />
          {{
            t(
              'qd.explore.bigNumber.change',
              { value: vm.changeFormatted, lag: params.compare_lag },
              params.compare_lag,
            )
          }}
        </template>
        <template v-else>{{ t('qd.explore.bigNumber.noPrevious') }}</template>
      </div>
    </div>
    <div v-if="vm.sparkline" class="qd-big-number__sparkline col">
      <qd-e-chart :option="vm.sparkline" :label="vm.formatted" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Dataset } from '../../types/domain'
import type { QueryResult } from '../../types/query'
import type { BigNumberParams } from '../../types/viz'
import { useVizContext } from '../../composables/useVizContext'
import QdEChart from '../../components/common/QdEChart.vue'
import { transformBigNumberProps } from './transformProps'

const props = defineProps<{
  params: BigNumberParams
  results: QueryResult[]
  width?: number
  height?: number
  dataset?: Dataset | null
}>()
const { context, t } = useVizContext(() => props.dataset)
const vm = computed(() => transformBigNumberProps(props.params, props.results, context.value))
/** The number scales with the available width (small dashboard items). */
const fontSize = computed(() => {
  const width = props.width ?? 0
  if (!width) return undefined
  const chars = Math.max(4, vm.value.formatted.length)
  return `${Math.round(Math.max(18, Math.min(56, (width / chars) * 1.6)))}px`
})
</script>

<style lang="scss">
.qd-big-number {
  height: 100%;
  min-height: 0;
  &__value-row {
    padding: 4px 8px;
    min-height: 0;
  }
  &__value {
    font-size: 48px;
    white-space: nowrap;
    font-weight: 600;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }
  &__subheader {
    opacity: 0.75;
  }
  &__change {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 2px;
    text-align: center;
    &--positive {
      color: #1b7a2f;
    }
    &--negative {
      color: #c62828;
    }
    &--neutral {
      opacity: 0.75;
    }
  }
  &__sparkline {
    min-height: 32px;
    overflow: hidden;
  }
}
.body--dark .qd-big-number__change {
  &--positive {
    color: #66bb6a;
  }
  &--negative {
    color: #ef5350;
  }
}
</style>
