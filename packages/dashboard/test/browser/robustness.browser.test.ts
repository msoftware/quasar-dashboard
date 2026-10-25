import { describe } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { delay, http, HttpResponse } from 'msw'
import { serverError } from '@jentsch/mock-backend/scenarios'
import QdDashboard from '../../src/components/dashboard/QdDashboard.vue'
import QdDatasetBrowser from '../../src/components/dataset/QdDatasetBrowser.vue'
import QdChartBuilder from '../../src/components/explore/QdChartBuilder.vue'
import QdChartList from '../../src/components/explore/QdChartList.vue'
import QdChartRenderer from '../../src/components/explore/QdChartRenderer.vue'
import type { ChartParams } from '../../src/types'
import { expect, test } from './fixtures'
import { chartParams, datasetById, fixtureResults, sized, textOf } from './helpers'

/**
 * Regression tests for the viz review of October 2026 (races, silent failures, leftovers) and for
 * the failures of the manual test run (docs/manueller-testplan.md, IDs in the test names).
 */

const pagedParams = (): ChartParams => ({
  ...chartParams(5),
  query_mode: 'raw',
  all_columns: ['order_id', 'country', 'revenue'],
  orderby: [['order_id', true]],
  server_pagination: true,
  page_length: 10,
})

async function renderPagedTable() {
  const params = pagedParams()
  const props = {
    params,
    results: fixtureResults(params),
    status: 'success' as const,
    dataset: datasetById(1),
  }
  const screen = await render(sized(QdChartRenderer, 900, 520), { props })
  await expect.element(screen.getByTestId('qd-viz-table')).toBeVisible()
  return { screen, props }
}

const nextPage = () => page.getByRole('button', { name: /next page|nächste seite/i })
const tableText = () => textOf(page.getByTestId('qd-viz-table'))

describe('table server pagination', () => {
  test('fast paging: a slow earlier page does not replace the later one', async ({ worker }) => {
    await renderPagedTable()
    await nextPage().click()
    await expect.poll(tableText).toMatch(/11–20/)
    // page 3 is slow, page 1 (requested right after) is fast
    let calls = 0
    worker.use(
      http.post('*/api/v1/chart/data', async () => {
        calls += 1
        await delay(calls === 1 ? 800 : 50)
        return undefined
      }),
    )
    await nextPage().click()
    await page.getByRole('button', { name: /previous page|vorherige seite/i }).click()
    await expect.poll(tableText).toMatch(/1–10/)
    // the aborted request for page 3 must not win afterwards
    await new Promise((r) => setTimeout(r, 1000))
    expect(await tableText()).toMatch(/1–10/)
    expect(await tableText()).not.toMatch(/21–30/)
  })

  test('a failed page request shows a message', async ({ worker }) => {
    worker.use(serverError('/api/v1/chart/data', { once: true }))
    await renderPagedTable()
    await nextPage().click()
    await expect.element(page.getByText(/Serverfehler/).first()).toBeVisible()
    expect(await tableText()).toMatch(/1–10/)
  })

  test('a refresh with the same query keeps the current page', async () => {
    const { screen, props } = await renderPagedTable()
    await nextPage().click()
    await expect.poll(tableText).toMatch(/11–20/)
    await screen.rerender({ ...props, results: fixtureResults(props.params) })
    await new Promise((r) => setTimeout(r, 300))
    expect(await tableText()).toMatch(/11–20/)
    // a different query starts on the first page again
    const params = { ...props.params, all_columns: ['order_id', 'region'] }
    await screen.rerender({ ...props, params, results: fixtureResults(params) })
    await expect.poll(tableText).toMatch(/1–10/)
  })
})

describe('unknown viz type', () => {
  test('the renderer names the type that is not registered', async () => {
    await render(sized(QdChartRenderer), {
      props: {
        params: { viz_type: 'my_gauge', datasource: '1__table' },
        results: [],
        status: 'error',
        error: null,
      },
    })
    await expect
      .element(page.getByText(/Diagrammtyp „my_gauge“ ist in dieser Anwendung nicht registriert/))
      .toBeVisible()
  })
})

describe('chart builder', () => {
  test('a failed save into a new dashboard removes that dashboard again', async ({
    worker,
    db,
  }) => {
    const before = db.dashboards.size
    worker.use(
      http.put('*/api/v1/chart/5', () => HttpResponse.json({ message: 'boom' }, { status: 500 })),
    )
    const screen = await render(sized(QdChartBuilder, 1280, 760), { props: { chartId: 5 } })
    await expect.element(screen.getByTestId('qd-viz-table')).toBeVisible()
    await screen.getByTestId('qd-save').click()
    await page.getByRole('radio', { name: 'Neues Dashboard' }).click()
    await userEvent.fill(page.getByTestId('qd-save-new-dashboard'), 'Leftover')
    await page.getByTestId('qd-save-confirm').click()
    await expect.element(page.getByText(/Speichern fehlgeschlagen/).first()).toBeVisible()
    await expect.poll(() => db.dashboards.size).toBe(before)
    expect([...db.dashboards.values()].some((d) => d.dashboard_title === 'Leftover')).toBe(false)
  })

  test('Ctrl+Enter inside a dialog does not run the builder query', async ({ worker }) => {
    let runs = 0
    worker.events.on('request:start', ({ request }) => {
      if (request.url.endsWith('/chart/data')) runs += 1
    })
    const screen = await render(sized(QdChartBuilder, 1280, 760), { props: { chartId: 5 } })
    await expect.element(screen.getByTestId('qd-viz-table')).toBeVisible()
    // request events arrive asynchronously from the service worker
    await new Promise((r) => setTimeout(r, 300))
    const initial = runs
    await screen.getByTestId('qd-save').click()
    await page.getByTestId('qd-save-name').click()
    await userEvent.keyboard('{Control>}{Enter}{/Control}')
    await new Promise((r) => setTimeout(r, 300))
    expect(runs).toBe(initial)
    worker.events.removeAllListeners()
  })
})

describe('manual test run 2026-10', () => {
  test('D-040: saved metrics show their verbose name in chips and sort options', async () => {
    const screen = await render(sized(QdChartBuilder, 1280, 760), { props: { chartId: 1 } })
    await expect.element(screen.getByTestId('qd-viz-bar')).toBeVisible()
    await expect
      .poll(() => textOf(page.getByTestId('qd-metric-chip').first()))
      .toMatch(/Total revenue/)
    const orderby = page.getByTestId('qd-orderby-key').element().closest('.q-field')
    expect(orderby?.textContent).toMatch(/Total revenue/)
  })

  test('D-164: a column width is applied exactly', async () => {
    const params = { ...chartParams(5), column_width: 300 }
    await render(sized(QdChartRenderer, 900, 520), {
      props: {
        params,
        results: fixtureResults(params),
        status: 'success',
        dataset: datasetById(1),
      },
    })
    await expect.element(page.getByTestId('qd-viz-table')).toBeVisible()
    const widths = () =>
      [...document.querySelectorAll('[data-testid="qd-viz-table"] thead th')].map((th) =>
        Math.round(th.getBoundingClientRect().width),
      )
    await expect.poll(widths).not.toHaveLength(0)
    expect(widths().every((w) => w === 300)).toBe(true)
  })

  test('G-22: a keyboard move can be undone', async () => {
    await render(sized(QdDashboard, 1280, 900), {
      props: { dashboardId: 2, syncUrl: false, edit: true },
    })
    await expect.element(page.getByTestId('qd-edit-badge')).toBeVisible()
    const tile = () =>
      [...document.querySelectorAll<HTMLElement>('.qd-dashboard-grid [data-item-id]')].find(
        (el) => Number(el.dataset.x) + Number(el.dataset.w) < 12,
      )
    await expect.poll(() => tile() !== undefined).toBe(true)
    const el = tile()!
    const x = Number(el.dataset.x)
    el.focus()
    await userEvent.keyboard('{ArrowRight}')
    await expect.poll(() => Number(el.dataset.x)).toBe(x + 1)
    await page.getByTestId('qd-undo').click()
    await expect.poll(() => Number(el.dataset.x)).toBe(x)
    await expect.element(page.getByTestId('qd-undo')).toBeDisabled()
  })

  test('M-06: list pages stay within a narrow container, wide tables scroll inside', async () => {
    for (const [component, testId] of [
      [QdDatasetBrowser, 'qd-dataset-browser'],
      [QdChartList, 'qd-chart-list'],
    ] as const) {
      const screen = await render(sized(component, 560, 600))
      const root = screen.getByTestId(testId)
      await expect.poll(() => root.element().querySelectorAll('tbody tr').length).toBeGreaterThan(0)
      const frame = screen.getByTestId('qd-test-frame').element().getBoundingClientRect()
      const right = Math.max(
        ...[...root.element().children].map((c) => c.getBoundingClientRect().right),
      )
      expect(right).toBeLessThanOrEqual(frame.right)
      screen.unmount()
    }
  })
})
