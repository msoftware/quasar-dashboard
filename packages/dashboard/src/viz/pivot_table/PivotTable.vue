<template>
  <div class="qd-pivot" data-testid="qd-viz-pivot_table">
    <q-markup-table flat dense separator="cell" class="qd-pivot__table">
      <thead>
        <tr v-for="(row, ri) in model.headerRows" :key="`h-${ri}`">
          <th
            v-if="ri === 0"
            class="qd-pivot__corner text-left"
            :rowspan="model.headerRows.length"
            :colspan="model.rowHeaderCount"
          >
            {{ model.corner }}
          </th>
          <th
            v-for="(cell, ci) in row"
            :key="`h-${ri}-${ci}`"
            :colspan="cell.colspan"
            :rowspan="cell.rowspan"
            :class="[
              `qd-pivot__head--${cell.kind}`,
              cell.kind === 'metric' ? 'text-right' : 'text-center',
            ]"
          >
            {{ cell.label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, ri) in model.rows" :key="`r-${ri}`" :class="`qd-pivot__row--${row.kind}`">
          <th
            v-for="(h, hi) in row.headers"
            :key="`rh-${ri}-${hi}`"
            class="text-left qd-pivot__row-head"
            scope="row"
          >
            {{ headerText(h) }}
          </th>
          <td
            v-for="(cell, ci) in row.cells"
            :key="`c-${ri}-${ci}`"
            class="text-right"
            :class="`qd-pivot__cell--${cell.kind}`"
            :style="cellStyle(cell.metric, cell.value, cell.kind)"
            data-testid="qd-pivot-cell"
          >
            {{ format(cell.value, cell.metric) }}
          </td>
        </tr>
      </tbody>
    </q-markup-table>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Dataset } from '../../types/domain'
import type { QueryResult } from '../../types/query'
import type { PivotParams } from '../../types/viz'
import { useVizContext } from '../../composables/useVizContext'
import { contrastText, interpolateColor, sequentialColors } from '../../utils/colors'
import { formatCellNumber } from '../../utils/format'
import { metricFormat } from '../shared/chart-options'
import type { PivotKind } from '../../utils/pivot'
import { transformPivotProps } from './transformProps'

const props = defineProps<{
  params: PivotParams
  results: QueryResult[]
  width?: number
  height?: number
  dataset?: Dataset | null
}>()
const { context } = useVizContext(() => props.dataset)

const model = computed(() => transformPivotProps(props.params, props.results, context.value))

/** Repeated row labels are hidden (visually merged cells). */
const headerText = (h: { label: string; show: boolean }) => (h.show ? h.label : '')
/** Cell value in the format of its metric; a missing combination shows "–". */
const format = (v: number | null, metric: string) =>
  v === null
    ? '–'
    : formatCellNumber(
        v,
        metricFormat(metric, props.params.number_format, context.value),
        context.value.locale,
      )
const palette = sequentialColors('blues')

function cellStyle(
  metric: string,
  value: number | null,
  kind: PivotKind,
): Record<string, string> | undefined {
  if (!props.params.heatmap_cells || kind !== 'value' || value === null) return undefined
  const r = model.value.ranges[metric]
  if (!r || r.max === r.min) return undefined
  const bg = interpolateColor(palette, (value - r.min) / (r.max - r.min))
  return { backgroundColor: bg, color: contrastText(bg) }
}
</script>

<style lang="scss">
.qd-pivot {
  height: 100%;
  overflow: auto;
  &__table {
    th,
    td {
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
  }
  &__corner,
  &__head--total,
  &__head--subtotal,
  &__row--total th,
  &__row--total td,
  &__cell--total {
    font-weight: 600;
  }
  &__row--subtotal th,
  &__row--subtotal td,
  &__cell--subtotal {
    font-style: italic;
  }
  &__row-head {
    font-weight: 500;
  }
}
</style>
