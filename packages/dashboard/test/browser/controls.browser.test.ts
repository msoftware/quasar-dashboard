import { describe, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import MetricControl from '../../src/components/explore/controls/MetricControl.vue'
import AdhocFilterControl from '../../src/components/explore/controls/AdhocFilterControl.vue'
import TimeRangeControl from '../../src/components/explore/controls/TimeRangeControl.vue'
import ColumnSelectControl from '../../src/components/explore/controls/ColumnSelectControl.vue'
import SaveChartDialog from '../../src/components/explore/SaveChartDialog.vue'
import QdChartBuilder from '../../src/components/explore/QdChartBuilder.vue'
import type { AdhocMetric, Metric, QueryFilter } from '../../src/types'
import { expect, test } from './fixtures'
import { datasetById, sized, textOf } from './helpers'

const sales = datasetById(1)

const optionTexts = () =>
  page
    .getByRole('option')
    .elements()
    .map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim())

describe('MetricControl (C-09, FR-EX-3)', () => {
  test('adds an ad-hoc metric with auto label and a saved metric', async () => {
    const onUpdate = vi.fn()
    const screen = await render(sized(MetricControl, 520, 160), {
      props: {
        modelValue: [] as Metric[],
        multiple: true,
        dataset: sales,
        'onUpdate:modelValue': onUpdate,
      },
    })
    await screen.getByTestId('qd-metric-add').click()
    await page.getByTestId('qd-metric-column').click()
    await page.getByRole('option', { name: /revenue$/ }).click()
    await page.getByTestId('qd-metric-save').click()
    const metric = onUpdate.mock.calls[0]?.[0]?.[0] as AdhocMetric
    expect(metric).toMatchObject({
      expressionType: 'SIMPLE',
      aggregate: 'SUM',
      column: { column_name: 'revenue' },
      label: 'SUM(revenue)',
      hasCustomLabel: false,
    })

    await screen.rerender({ modelValue: [metric] })
    await expect.element(screen.getByTestId('qd-metric-chip')).toBeVisible()
    await screen.getByTestId('qd-metric-add').click()
    await page.getByTestId('qd-metric-tab-saved').click()
    await page.getByTestId('qd-metric-saved-select').click()
    await page.getByRole('option', { name: /Total revenue/ }).click()
    await page.getByTestId('qd-metric-save').click()
    expect(onUpdate.mock.calls.at(-1)?.[0]).toEqual([metric, 'total_revenue'])
  })

  test('allows only COUNT/COUNT_DISTINCT on string columns and custom labels', async () => {
    const onUpdate = vi.fn()
    const screen = await render(sized(MetricControl, 520, 160), {
      props: { modelValue: null, multiple: false, dataset: sales, 'onUpdate:modelValue': onUpdate },
    })
    await screen.getByTestId('qd-metric-add').click()
    await page.getByTestId('qd-metric-column').click()
    await page.getByRole('option', { name: /region$/ }).click()
    await page.getByTestId('qd-metric-aggregate').click()
    expect(optionTexts().map((o) => o.split(' ')[0])).toEqual(['COUNT', 'COUNT_DISTINCT'])
    await page.getByRole('option', { name: /^COUNT ·/ }).click()
    await userEvent.fill(page.getByTestId('qd-metric-label'), 'Orders with region')
    await page.getByTestId('qd-metric-save').click()
    expect(onUpdate.mock.calls[0]?.[0]).toMatchObject({
      label: 'Orders with region',
      hasCustomLabel: true,
      aggregate: 'COUNT',
    })
  })

  test('reorders metrics with Alt+Arrow keys', async () => {
    const onUpdate = vi.fn()
    const metrics: Metric[] = ['count', 'total_revenue']
    const screen = await render(sized(MetricControl, 520, 160), {
      props: { modelValue: metrics, dataset: sales, 'onUpdate:modelValue': onUpdate },
    })
    const first = screen.getByTestId('qd-metric-chip').first()
    ;(first.element().querySelector('.qd-chip-button') as HTMLElement).focus()
    await userEvent.keyboard('{Alt>}{ArrowRight}{/Alt}')
    expect(onUpdate).toHaveBeenLastCalledWith(['total_revenue', 'count'])
  })
})

describe('AdhocFilterControl (C-10, FR-EX-5)', () => {
  test('offers operators by column type and IN values via autocomplete', async () => {
    const onUpdate = vi.fn()
    const screen = await render(sized(AdhocFilterControl, 520, 160), {
      props: { modelValue: [] as QueryFilter[], dataset: sales, 'onUpdate:modelValue': onUpdate },
    })
    await screen.getByTestId('qd-filter-add').click()
    await page.getByTestId('qd-filter-column').click()
    await page.getByRole('option', { name: /is_returned$/ }).click()
    await page.getByTestId('qd-filter-operator').click()
    expect(optionTexts().map((o) => o.split(' ·')[0])).toEqual(['IS TRUE', 'IS FALSE', 'IS NULL'])
    await userEvent.keyboard('{Escape}')

    await page.getByTestId('qd-filter-column').click()
    await page.getByRole('option', { name: /quantity$/ }).click()
    await page.getByTestId('qd-filter-operator').click()
    expect(optionTexts().map((o) => o.split(' ·')[0])).toEqual([
      '==',
      '!=',
      '>',
      '<',
      '>=',
      '<=',
      'IN',
      'NOT IN',
      'IS NULL',
      'IS NOT NULL',
    ])
    await userEvent.keyboard('{Escape}')

    await page.getByTestId('qd-filter-column').click()
    await page.getByRole('option', { name: /region$/ }).click()
    await page.getByTestId('qd-filter-operator').click()
    await page.getByRole('option', { name: /^IN ·/ }).click()
    await page.getByTestId('qd-filter-value').click()
    await page.getByRole('option', { name: 'EMEA' }).click()
    await page.getByRole('option', { name: 'APAC' }).click()
    await userEvent.keyboard('{Escape}')
    await page.getByTestId('qd-filter-save').click()
    expect(onUpdate).toHaveBeenLastCalledWith([{ col: 'region', op: 'IN', val: ['EMEA', 'APAC'] }])
  })

  test('order_date only offers TEMPORAL_RANGE', async () => {
    const screen = await render(sized(AdhocFilterControl, 520, 160), {
      props: { modelValue: [], dataset: sales },
    })
    await screen.getByTestId('qd-filter-add').click()
    await page.getByTestId('qd-filter-column').click()
    await page.getByRole('option', { name: /order_date$/ }).click()
    await page.getByTestId('qd-filter-operator').click()
    expect(optionTexts().map((o) => o.split(' ·')[0])).toEqual(['TEMPORAL_RANGE'])
  })
})

describe('TimeRangeControl (C-11, FR-EX-6)', () => {
  test('presets, advanced expressions with preview and custom dates', async () => {
    const onUpdate = vi.fn()
    const screen = await render(sized(TimeRangeControl, 460, 560), {
      props: { modelValue: 'No filter', 'onUpdate:modelValue': onUpdate },
    })
    await expect.poll(() => textOf(screen.getByTestId('qd-time-range'))).toMatch(/Kein Filter/)
    await screen.getByTestId('qd-time-range').click()
    await page.getByTestId('qd-time-range-mode-last').click()
    await page.getByRole('radio', { name: 'Letztes Quartal' }).click()
    await expect
      .poll(() => textOf(page.getByTestId('qd-time-range-preview')))
      .toBe('2026-03-30 ≤ t < 2026-06-30')
    await expect(page.getByTestId('qd-time-range-menu')).toMatchScreenshot('time-range-picker')
    await page.getByTestId('qd-time-range-apply').click()
    expect(onUpdate).toHaveBeenLastCalledWith('Last quarter')

    await screen.rerender({ modelValue: 'Last quarter' })
    await expect.poll(() => textOf(screen.getByTestId('qd-time-range'))).toMatch(/Letztes Quartal/)
    await screen.getByTestId('qd-time-range').click()
    await page.getByTestId('qd-time-range-mode-advanced').click()
    await userEvent.fill(page.getByTestId('qd-time-range-start'), '7 days ago')
    await userEvent.fill(page.getByTestId('qd-time-range-end'), 'today')
    await expect
      .poll(() => textOf(page.getByTestId('qd-time-range-preview')))
      .toBe('2026-06-23 ≤ t < 2026-06-30')
    await userEvent.fill(page.getByTestId('qd-time-range-end'), 'gestern')
    await expect
      .poll(() => textOf(page.getByTestId('qd-time-range-preview')))
      .toBe('Ungültiger Zeitbereich')
    await expect.element(page.getByTestId('qd-time-range-apply')).toBeDisabled()
    await userEvent.fill(page.getByTestId('qd-time-range-end'), '')
    await page.getByTestId('qd-time-range-apply').click()
    expect(onUpdate).toHaveBeenLastCalledWith('7 days ago :')
  })
})

describe('ColumnSelectControl (C-12, FR-EX-4)', () => {
  test('offers only groupable columns (or temporal ones for the time column)', async () => {
    const screen = await render(sized(ColumnSelectControl, 420, 300), {
      props: {
        modelValue: [] as string[] | null,
        multiple: true,
        dataset: sales,
        kind: 'groupby' as 'groupby' | 'temporal',
        label: 'Dimensionen',
      },
    })
    await screen.getByTestId('qd-column-select').click()
    const names = optionTexts()
    expect(names.some((n) => n.endsWith('order_id'))).toBe(false)
    expect(names.some((n) => n.endsWith('region'))).toBe(true)
    await userEvent.keyboard('{Escape}')
    await screen.rerender({ kind: 'temporal', multiple: false, modelValue: null })
    await screen.getByTestId('qd-column-select').click()
    expect(optionTexts()).toHaveLength(1)
    expect(optionTexts()[0]).toMatch(/order_date$/)
  })
})

describe('Control panel validation (C-13, FR-EX-12)', () => {
  test('duplicate metric labels show an error at the control and disable running', async () => {
    const screen = await render(sized(QdChartBuilder, 1280, 760), { props: { chartId: 5 } })
    await expect.element(screen.getByTestId('qd-viz-table')).toBeVisible()
    await expect.element(screen.getByTestId('qd-run')).toBeEnabled()
    await screen.getByTestId('qd-metric-add').click()
    await page.getByTestId('qd-metric-tab-saved').click()
    await page.getByTestId('qd-metric-saved-select').click()
    await page.getByRole('option', { name: /\(count\)$/ }).click()
    await page.getByTestId('qd-metric-save').click()
    await expect
      .poll(() => textOf(screen.getByTestId('qd-control-metrics')))
      .toMatch(/Doppelte Bezeichnung „Count“/)
    await expect.element(screen.getByTestId('qd-run')).toBeDisabled()
    await expect.element(screen.getByTestId('qd-validation-notice')).toBeVisible()
  })

  test('data changes mark the preview as stale, customize changes do not (FR-EX-8)', async () => {
    const screen = await render(sized(QdChartBuilder, 1280, 760), { props: { chartId: 5 } })
    await expect.element(screen.getByTestId('qd-viz-table')).toBeVisible()
    await screen.getByTestId('qd-tab-customize').click()
    await screen.getByTestId('qd-input-show_totals').click()
    await expect.element(screen.getByTestId('qd-table-totals')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('qd-stale')).not.toBeInTheDocument()
    await screen.getByTestId('qd-tab-data').click()
    await screen.getByTestId('qd-input-row_limit').click()
    await page.getByRole('option', { name: '50', exact: true }).click()
    await userEvent.keyboard('{Escape}')
    await expect.element(screen.getByTestId('qd-stale')).toBeVisible()
    await userEvent.keyboard('{Control>}{Enter}{/Control}')
    await expect.element(screen.getByTestId('qd-stale')).not.toBeInTheDocument()
  })
})

describe('SaveChartDialog (C-14, FR-EX-10)', () => {
  test('requires a name and emits save as new or into an existing dashboard', async () => {
    const onSave = vi.fn()
    await render(SaveChartDialog, {
      props: { modelValue: true, initialName: '', canOverwrite: true, onSave },
    })
    await expect.element(page.getByTestId('qd-save-confirm')).toBeDisabled()
    await userEvent.fill(page.getByTestId('qd-save-name'), 'My chart')
    await page.getByRole('radio', { name: 'Bestehendes Dashboard' }).click()
    await expect.element(page.getByTestId('qd-save-confirm')).toBeDisabled()
    await page.getByTestId('qd-save-dashboard').click()
    await page.getByRole('option', { name: 'Sales Overview' }).click()
    await page.getByTestId('qd-save-as-new').click()
    expect(onSave).toHaveBeenLastCalledWith({
      asNew: true,
      sliceName: 'My chart',
      description: null,
      dashboardId: 1,
      newDashboardTitle: null,
    })
    await page.getByTestId('qd-save-confirm').click()
    expect(onSave.mock.calls.at(-1)?.[0]).toMatchObject({ asNew: false })
  })
})
