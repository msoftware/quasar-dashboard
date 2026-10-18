import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import type { Chart, Dataset, Id, NativeFilter } from '../types/domain'
import type { ExtraFormData } from '../types/viz'
import {
  buildChartFilterState,
  type ChartFilterState,
  type FilterValues,
} from '../utils/native-filters'

export interface UseNativeFiltersSource {
  filters: MaybeRefOrGetter<NativeFilter[]>
  /** Applied filter values per filter id. */
  values: MaybeRefOrGetter<FilterValues>
  charts: MaybeRefOrGetter<Chart[]>
  dataset: (id: Id) => Dataset | null
}

/** Computes the `ExtraFormData` per chart (scope and dataset matching, required filters). */
export function useNativeFilters(source: UseNativeFiltersSource) {
  const states = computed<Record<Id, ChartFilterState>>(() => {
    const filters = toValue(source.filters)
    const values = toValue(source.values)
    return Object.fromEntries(
      toValue(source.charts).map((c) => [
        c.id,
        buildChartFilterState(filters, values, c, source.dataset(c.datasource_id)),
      ]),
    )
  })
  const extraFor = (chartId: Id): ExtraFormData => states.value[chartId]?.extra ?? { filters: [] }
  return { states, extraFor }
}
