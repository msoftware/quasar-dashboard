<template>
  <v-chart
    class="qd-echart"
    :option="option"
    :theme="$q.dark.isActive ? 'dark' : LIGHT"
    :autoresize="true"
    :init-options="{ renderer: 'canvas' }"
    :update-options="{ notMerge: true }"
    role="img"
    :aria-label="label"
    data-testid="qd-echart"
  />
</template>

<script setup lang="ts">
import VChart from 'vue-echarts'

defineProps<{ option: Record<string, unknown>; label: string }>()

/** Default ECharts theme (an empty theme object). */
const LIGHT = {}
</script>

<style lang="scss">
.qd-echart {
  width: 100%;
  height: 100%;
  min-height: 0;
}
</style>
