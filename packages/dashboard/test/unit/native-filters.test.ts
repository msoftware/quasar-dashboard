import { describe, expect, it } from 'vitest'
import type { Dataset, NativeFilter } from '../../src/types'
import {
  buildChartFilterState,
  canCascadeFrom,
  cascadeFilters,
  defaultFilterValues,
  isEmptyFilterValue,
  toQueryFilters,
} from '../../src/utils/native-filters'

const ds = (id: number, columns: string[], temporal: string | null = null): Dataset => ({
  id,
  table_name: `t${id}`,
  schema: null,
  database: { id: 1, database_name: 'db' },
  description: null,
  main_dttm_col: temporal,
  columns: [...columns, ...(temporal ? [temporal] : [])].map((c, i) => ({
    id: i,
    column_name: c,
    verbose_name: null,
    type: c === temporal ? 'TIMESTAMP' : 'VARCHAR',
    type_generic: c === temporal ? 2 : 1,
    is_dttm: c === temporal,
    groupby: true,
    filterable: true,
    description: null,
  })),
  metrics: [],
  changed_on: '',
})

function filter(
  over: Partial<NativeFilter> & Pick<NativeFilter, 'id' | 'filterType'>,
): NativeFilter {
  return {
    name: over.id,
    targets: [{ datasetId: 1, column: { name: 'region' } }],
    controlValues: {},
    defaultDataMask: { filterState: { value: null } },
    cascadeParentIds: [],
    scope: { rootPath: ['ROOT_ID'], excluded: [] },
    ...over,
  }
}

const sales = ds(1, ['region', 'country', 'revenue'], 'order_date')
const other = ds(2, ['region', 'page'], 'ts')
const noTime = ds(3, ['page'])

describe('native filter scope & dataset matching (U-29)', () => {
  const region = filter({
    id: 'f-region',
    filterType: 'filter_select',
    controlValues: { multiSelect: true },
  })
  const time = filter({ id: 'f-time', filterType: 'filter_time', targets: [{ datasetId: 1 }] })
  const grain = filter({
    id: 'f-grain',
    filterType: 'filter_timegrain',
    targets: [{ datasetId: 1 }],
  })
  const tcol = filter({ id: 'f-col', filterType: 'filter_timecolumn', targets: [{ datasetId: 1 }] })
  const range = filter({
    id: 'f-range',
    filterType: 'filter_range',
    targets: [{ datasetId: 1, column: { name: 'revenue' } }],
  })
  const all = [region, time, grain, tcol, range]
  const values = {
    'f-region': ['EMEA', 'APAC'],
    'f-time': 'Last year',
    'f-grain': 'P1M',
    'f-col': 'order_date',
    'f-range': [10, null],
  }

  it('applies all filters to a chart of the target dataset', () => {
    const state = buildChartFilterState(all, values, { id: 1, datasource_id: 1 }, sales)
    expect(state.extra).toEqual({
      filters: [
        { col: 'region', op: 'IN', val: ['EMEA', 'APAC'], isExtra: true },
        { col: 'revenue', op: '>=', val: 10, isExtra: true },
      ],
      time_range: 'Last year',
      time_grain: 'P1M',
      granularity: 'order_date',
    })
    expect(state.applied.map((a) => a.filterId)).toEqual([
      'f-region',
      'f-time',
      'f-grain',
      'f-col',
      'f-range',
    ])
    expect(state.rejected).toEqual([])
  })

  it('applies to other datasets with a same-named column and rejects otherwise', () => {
    const state = buildChartFilterState(all, values, { id: 2, datasource_id: 2 }, other)
    expect(state.extra.filters).toEqual([
      { col: 'region', op: 'IN', val: ['EMEA', 'APAC'], isExtra: true },
    ])
    expect(state.extra.time_range).toBe('Last year')
    expect(state.rejected.map((r) => [r.filterId, r.reason])).toEqual([
      ['f-col', 'no_temporal_column'],
      ['f-range', 'dataset_mismatch'],
    ])
    const none = buildChartFilterState(all, values, { id: 3, datasource_id: 3 }, noTime)
    expect(none.applied).toEqual([])
    expect(none.rejected.map((r) => r.reason)).toEqual([
      'dataset_mismatch',
      'no_temporal_column',
      'no_temporal_column',
      'no_temporal_column',
      'dataset_mismatch',
    ])
  })

  it('rejects a time grain for charts without a time axis', () => {
    const state = buildChartFilterState(all, values, { id: 1, datasource_id: 1 }, sales, {
      usesTimeGrain: false,
    })
    expect(state.extra.time_grain).toBeUndefined()
    expect(state.extra.time_range).toBe('Last year')
    expect(state.applied.map((a) => a.filterId)).not.toContain('f-grain')
    expect(state.rejected).toEqual([
      { filterId: 'f-grain', name: 'f-grain', reason: 'no_time_axis' },
    ])
  })

  it('ignores filters for charts outside the scope', () => {
    const scoped = { ...region, scope: { rootPath: ['ROOT_ID'] as ['ROOT_ID'], excluded: [7] } }
    expect(
      buildChartFilterState([scoped], values, { id: 7, datasource_id: 1 }, sales).applied,
    ).toEqual([])
    expect(
      buildChartFilterState([scoped], values, { id: 8, datasource_id: 1 }, sales).applied,
    ).toHaveLength(1)
  })

  it('reports required filters without value (U-30)', () => {
    const required = { ...region, controlValues: { enableEmptyFilter: true } }
    const state = buildChartFilterState(
      [required],
      { 'f-region': [] },
      { id: 1, datasource_id: 1 },
      sales,
    )
    expect(state.missingRequired).toEqual([{ filterId: 'f-region', name: 'f-region' }])
    expect(
      buildChartFilterState([required], {}, { id: 1, datasource_id: 2 }, other).missingRequired,
    ).toHaveLength(1)
    expect(
      buildChartFilterState([required], {}, { id: 1, datasource_id: 3 }, noTime).missingRequired,
    ).toEqual([])
  })

  it('maps select/range values to operators', () => {
    const single = { ...region, controlValues: {} }
    expect(toQueryFilters(single, 'region', 'EMEA')).toEqual([
      { col: 'region', op: '==', val: 'EMEA', isExtra: true },
    ])
    expect(toQueryFilters(region, 'region', 'EMEA')).toEqual([
      { col: 'region', op: 'IN', val: ['EMEA'], isExtra: true },
    ])
    const inverse = { ...region, controlValues: { multiSelect: true, inverseSelection: true } }
    expect(toQueryFilters(inverse, 'region', ['A'])).toEqual([
      { col: 'region', op: 'NOT IN', val: ['A'], isExtra: true },
    ])
    expect(
      toQueryFilters({ ...region, controlValues: { inverseSelection: true } }, 'region', 'A')[0]
        ?.op,
    ).toBe('!=')
    expect(toQueryFilters(range, 'revenue', [null, 5])).toEqual([
      { col: 'revenue', op: '<=', val: 5, isExtra: true },
    ])
    expect(toQueryFilters(range, 'revenue', [1, 5])).toHaveLength(2)
    expect(toQueryFilters(region, 'region', [])).toEqual([])
  })

  it('detects empty values per filter type and computes defaults', () => {
    expect(isEmptyFilterValue(region, null)).toBe(true)
    expect(isEmptyFilterValue(region, [])).toBe(true)
    expect(isEmptyFilterValue(region, 'x')).toBe(false)
    expect(isEmptyFilterValue(range, [null, null])).toBe(true)
    expect(isEmptyFilterValue(range, [0, null])).toBe(false)
    expect(isEmptyFilterValue(time, 'No filter')).toBe(true)
    expect(isEmptyFilterValue(time, 'Last week')).toBe(false)
    expect(isEmptyFilterValue(grain, '')).toBe(true)
    expect(
      defaultFilterValues([{ ...time, defaultDataMask: { filterState: { value: 'Last week' } } }]),
    ).toEqual({ 'f-time': 'Last week' })
  })

  it('builds cascading parent filters for the values query of a child', () => {
    const country = filter({
      id: 'f-country',
      filterType: 'filter_select',
      targets: [{ datasetId: 1, column: { name: 'country' } }],
      cascadeParentIds: ['f-region'],
    })
    expect(cascadeFilters(country, [region, country], { 'f-region': ['EMEA'] })).toEqual([
      { col: 'region', op: 'IN', val: ['EMEA'] },
    ])
    expect(cascadeFilters(country, [region, country], { 'f-region': null })).toEqual([])
  })

  it('offers only parents whose column exists in the child dataset (P-05)', () => {
    const page = filter({
      id: 'f-page',
      filterType: 'filter_select',
      targets: [{ datasetId: 2, column: { name: 'page' } }],
    })
    const country = filter({
      id: 'f-country',
      filterType: 'filter_select',
      targets: [{ datasetId: 1, column: { name: 'country' } }],
      cascadeParentIds: ['f-region', 'f-page'],
    })
    const regionOnOther = {
      ...region,
      id: 'f-region2',
      targets: [{ datasetId: 2, column: { name: 'region' } }],
    }
    // same dataset, or another dataset whose column the child's dataset has
    expect(canCascadeFrom(region, country, sales)).toBe(true)
    expect(canCascadeFrom(regionOnOther, country, sales)).toBe(true)
    // "page" is not a column of sales: the values query would answer 422
    expect(canCascadeFrom(page, country, sales)).toBe(false)
    // not itself, only value filters with a column
    expect(canCascadeFrom(country, country, sales)).toBe(false)
    expect(canCascadeFrom(time, country, sales)).toBe(false)
    expect(canCascadeFrom(range, country, sales)).toBe(false)
    // child dataset not loaded yet: only parents on the same dataset
    expect(canCascadeFrom(region, country, null)).toBe(true)
    expect(canCascadeFrom(regionOnOther, country, null)).toBe(false)
    expect(canCascadeFrom(regionOnOther, country, other)).toBe(false) // a different dataset than the child's

    // saved configurations: with the child's dataset, unusable parents are skipped
    const values = { 'f-region': ['EMEA'], 'f-page': ['/home'] }
    expect(cascadeFilters(country, [region, page, country], values, sales)).toEqual([
      { col: 'region', op: 'IN', val: ['EMEA'] },
    ])
    expect(cascadeFilters(country, [region, page, country], values)).toHaveLength(2)
  })
})
