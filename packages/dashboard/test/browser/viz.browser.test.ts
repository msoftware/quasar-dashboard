import { afterEach, describe, vi } from 'vitest'
import { page } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import QdChartRenderer from '../../src/components/explore/QdChartRenderer.vue'
import type { ChartParams, QueryResult } from '../../src/types'
import { expect, test } from './fixtures'
import { chartParams, datasetById, fixtureResults, setDark, settle, sized, textOf } from './helpers'

afterEach(() => setDark(false))

/** C-01…C-08: every viz type renders the fixture (light and dark) – visual regression. */
const CASES: Array<[string, number, Partial<ChartParams>?]> = [
  ['table', 5],
  ['big_number', 4],
  ['bar', 1],
  ['line', 2],
  ['pie', 3],
  ['scatter', 6],
  ['heatmap', 7],
  ['pivot_table', 8],
]

describe('viz types render fixtures (C-01…C-08)', () => {
  for (const [type, chartId, override] of CASES) {
    for (const dark of [false, true]) {
      test(`${type} (${dark ? 'dark' : 'light'})`, async () => {
        setDark(dark)
        const params = { ...chartParams(chartId), ...override } as ChartParams
        const screen = await render(sized(QdChartRenderer), {
          props: {
            params,
            results: fixtureResults(params),
            status: 'success',
            dataset: datasetById(1),
          },
        })
        await expect.element(screen.getByTestId(`qd-viz-${type}`)).toBeVisible()
        await settle()
        await expect(page.getByTestId('qd-test-frame')).toMatchScreenshot(
          `${type}-${dark ? 'dark' : 'light'}`,
        )
      })
    }
  }

  test('table: totals row, conditional formatting and client side sorting', async () => {
    const params = chartParams(5)
    const screen = await render(sized(QdChartRenderer, 800, 520), {
      props: { params, results: fixtureResults(params), status: 'success' },
    })
    await expect
      .poll(() => textOf(screen.getByTestId('qd-table-totals')))
      .toMatch(/Summe\s*5\.?000/)
    // SMART_NUMBER in table cells: full value with up to two decimals
    const firstMetricCell = screen.getByRole('cell', { name: /^734\.869,6\d$/ })
    await expect.element(firstMetricCell).toBeVisible()
    expect(getComputedStyle(firstMetricCell.element()).backgroundColor).toBe('rgb(46, 125, 50)')
    await screen.getByRole('columnheader', { name: /country/ }).click()
    await expect.poll(() => textOf(screen.getByRole('row').nth(1))).toMatch(/Argentina/)
  })

  test('big number: change vs. previous period with sentiment', async () => {
    const params = chartParams(4)
    const screen = await render(sized(QdChartRenderer), {
      props: { params, results: fixtureResults(params), status: 'success' },
    })
    await expect.poll(() => textOf(screen.getByTestId('qd-big-number-value'))).toMatch(/€/)
    await expect
      .poll(() => textOf(screen.getByTestId('qd-big-number-change')))
      .toMatch(/Vorperiode/)
  })

  test('renderer states: loading, error with retry, empty (FR-GEN-1…3)', async () => {
    const params = chartParams(4)
    const onRetry = vi.fn()
    const screen = await render(sized(QdChartRenderer), {
      props: {
        params,
        results: [] as QueryResult[],
        status: 'loading' as 'loading' | 'error' | 'success',
        error: null as Error | null,
        onRetry,
      },
    })
    await expect.element(screen.getByTestId('qd-loading')).toBeVisible()
    await screen.rerender({ status: 'error', error: new Error('boom') })
    await expect.poll(() => textOf(screen.getByTestId('qd-chart-error'))).toMatch(/boom/)
    await screen.getByTestId('qd-retry').click()
    expect(onRetry).toHaveBeenCalledTimes(1)
    const empty = fixtureResults(params).map((r) => ({ ...r, data: [], rowcount: 0 }))
    await screen.rerender({ status: 'success', error: null, results: empty })
    await expect.element(screen.getByTestId('qd-empty-result')).toBeVisible()
  })

  test('self-loading mode by chart id', async () => {
    const screen = await render(sized(QdChartRenderer), { props: { chartId: 4, showTitle: true } })
    await expect.element(screen.getByTestId('qd-viz-big_number')).toBeVisible()
    await expect.element(screen.getByText('Total Revenue')).toBeVisible()
    await expect
      .element(screen.getByRole('figure'))
      .toHaveAttribute('aria-label', 'Big Number: Total Revenue')
  })
})
