/* eslint-disable vue/one-component-per-file -- small harness components (slots, layout around a control) */
import { describe } from 'vitest'
import { defineComponent, h } from 'vue'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { delay, http, HttpResponse } from 'msw'
import { serverError } from '@jentsch/mock-backend/scenarios'
import QdDashboard from '../../src/components/dashboard/QdDashboard.vue'
import QdDashboardList from '../../src/components/dashboard/QdDashboardList.vue'
import QdDatasetBrowser from '../../src/components/dataset/QdDatasetBrowser.vue'
import QdDatasetPreview from '../../src/components/dataset/QdDatasetPreview.vue'
import AdhocFilterControl from '../../src/components/explore/controls/AdhocFilterControl.vue'
import MetricControl from '../../src/components/explore/controls/MetricControl.vue'
import TimeRangeControl from '../../src/components/explore/controls/TimeRangeControl.vue'
import FilterIndicator from '../../src/components/filters/FilterIndicator.vue'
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

describe('manual test run 2026-10: findings', () => {
  test('B-19, D-128: time range modes fit, the calendar opens at the app date', async () => {
    const screen = await render(sized(TimeRangeControl, 460, 560), {
      props: { modelValue: 'No filter' },
    })
    await screen.getByTestId('qd-time-range').click()
    const modes = page.getByTestId('qd-time-range-mode').element()
    const clipped = [...modes.querySelectorAll<HTMLElement>('.q-btn__content')].filter(
      (c) => c.scrollWidth > c.clientWidth,
    )
    expect(clipped).toHaveLength(0)
    await page.getByTestId('qd-time-range-mode-custom').click()
    await expect.poll(() => textOf(page.getByTestId('qd-time-range-date'))).toMatch(/Juni.*2026/)
  })

  test('Teil F: the time range menu stays inside a low window when it grows', async () => {
    await page.viewport(1280, 600)
    try {
      await render(
        defineComponent({
          setup: () => () =>
            h('div', { style: { paddingTop: '260px', width: '320px' } }, [
              h(TimeRangeControl, { modelValue: 'No filter' }),
            ]),
        }),
      )
      await page.getByTestId('qd-time-range').click()
      const apply = () => page.getByTestId('qd-time-range-apply').element().getBoundingClientRect()
      for (const mode of ['custom', 'advanced', 'last', 'custom']) {
        await page.getByTestId(`qd-time-range-mode-${mode}`).click()
        await expect.poll(() => apply().bottom).toBeLessThanOrEqual(window.innerHeight)
        expect(apply().top).toBeGreaterThanOrEqual(0)
      }
    } finally {
      await page.viewport(1280, 800)
    }
  })

  test('Teil F: "Show title" shows the chart name above a standalone chart', async () => {
    const title = () => document.querySelector('.qd-chart-renderer__title')?.textContent?.trim()
    const shown = await render(sized(QdChartRenderer, 640, 400), { props: { chartId: 1 } })
    await expect.element(page.getByTestId('qd-viz-bar')).toBeVisible()
    expect(title()).toBe('Revenue by Region')
    shown.unmount()
    await render(sized(QdChartRenderer, 640, 400), {
      props: { chartId: 1, params: { ...chartParams(1), show_title: false } },
    })
    await expect.element(page.getByTestId('qd-viz-bar')).toBeVisible()
    expect(title()).toBeUndefined()
  })

  test('Teil F: "Show title" off leaves the dashboard tile header empty', async ({ db }) => {
    db.charts.get(1)!.params.show_title = false
    await render(sized(QdDashboard, 1280, 900), { props: { dashboardId: 1, syncUrl: false } })
    const header = (id: string) =>
      page.getByTestId(`qd-item-${id}`).element().querySelector('.qd-dashboard-item__title')
    await expect
      .poll(() => header('chart-2')?.textContent?.trim())
      .toBe('Monthly Revenue by Region')
    expect(header('chart-1')?.textContent?.trim()).toBe('')
    // the name stays available to screen readers
    expect(page.getByTestId('qd-item-chart-1').element().getAttribute('aria-label')).toMatch(
      /Revenue by Region/,
    )
    expect(document.querySelector('.qd-chart-renderer__title')).toBeNull()
  })

  test('C-14: a search without hits says so and offers a reset', async () => {
    await render(sized(QdChartList, 1100, 600))
    await expect.poll(() => document.querySelectorAll('tbody tr').length).toBeGreaterThan(0)
    await page.getByTestId('qd-chart-search').fill('zzz')
    await expect
      .poll(() => textOf(page.getByTestId('qd-empty-state')))
      .toMatch(/Keine passenden Charts/)
    await page.getByTestId('qd-empty-state-action').click()
    await expect.poll(() => document.querySelectorAll('tbody tr').length).toBeGreaterThan(0)
  })

  test('E-08: an emptied dashboard title shows "Pflichtfeld"', async () => {
    await render(sized(QdDashboardList, 1100, 700))
    await page.getByTestId('qd-dashboard-new').click()
    await page.getByTestId('qd-create-dashboard-title').fill('x')
    await page.getByTestId('qd-create-dashboard-title').fill('')
    await expect.poll(() => textOf(page.getByTestId('qd-create-dashboard'))).toMatch(/Pflichtfeld/)
  })

  test('D-106: a filter without value shows "Pflichtfeld" once the field was left', async () => {
    const sales = datasetById(1)
    const screen = await render(sized(AdhocFilterControl, 520, 160), {
      props: { modelValue: [], dataset: sales },
    })
    await screen.getByTestId('qd-filter-add').click()
    await page.getByTestId('qd-filter-column').click()
    await page.getByRole('option', { name: /quantity$/ }).click()
    await page.getByTestId('qd-filter-operator').click()
    await page.getByRole('option', { name: /^> ·/ }).click()
    expect(textOf(page.getByRole('dialog'))).not.toMatch(/Pflichtfeld/)
    await page.getByTestId('qd-filter-value').click()
    await userEvent.keyboard('{Tab}')
    await expect.poll(() => textOf(page.getByRole('dialog'))).toMatch(/Pflichtfeld/)
  })

  test('D-055: Alt+arrow keeps the focus on the moved metric chip', async () => {
    const screen = await render(sized(MetricControl, 520, 160), {
      props: {
        modelValue: ['count', 'total_revenue'],
        dataset: datasetById(1),
        'onUpdate:modelValue': (v: string[]) => void screen.rerender({ modelValue: v }),
      },
    })
    const buttons = () => [...document.querySelectorAll<HTMLElement>('.qd-chip-button')]
    buttons()[0]!.focus()
    await userEvent.keyboard('{Alt>}{ArrowRight}{/Alt}')
    await expect.poll(() => document.activeElement?.textContent?.trim()).toBe('Count')
    expect(buttons().indexOf(document.activeElement as HTMLElement)).toBe(1)
  })

  test('D-390: dataset panel entries can be added without dragging', async () => {
    const screen = await render(sized(QdChartBuilder, 1280, 760), { props: { chartId: 1 } })
    await expect.element(screen.getByTestId('qd-viz-bar')).toBeVisible()
    await expect.poll(() => page.getByTestId('qd-metric-chip').elements().length).toBe(1)
    // D-030: the floating label of a required field carries the asterisk
    expect(page.getByTestId('qd-input-x_axis').element().closest('.q-field')?.textContent).toMatch(
      /\*/,
    )
    await page.getByTestId('qd-panel-metric').first().click()
    await page
      .getByTestId('qd-panel-add')
      .getByText(/Metriken/)
      .click()
    await expect.poll(() => page.getByTestId('qd-metric-chip').elements().length).toBe(2)
  })

  test('H-06: the filter indicator names time ranges and grains', async () => {
    await render(FilterIndicator, {
      props: {
        state: {
          extra: { filters: [] },
          applied: [
            {
              filterId: 't',
              name: 'Zeitraum',
              filterType: 'filter_time',
              column: null,
              value: 'Last year',
            },
            {
              filterId: 'g',
              name: 'Raster',
              filterType: 'filter_timegrain',
              column: null,
              value: 'P3M',
            },
          ],
          rejected: [],
          missingRequired: [],
        },
      },
    })
    await page.getByTestId('qd-filter-indicator').hover()
    await expect
      .poll(() => document.querySelector('.qd-filter-indicator__tooltip')?.textContent ?? '')
      .toMatch(/Zeitraum: Letztes Jahr.*Raster: Quartal/)
  })

  test('B-09, B-20: a builder opened on a dataset is unchanged until configured', async () => {
    const dirty: boolean[] = []
    await render(
      sized(
        defineComponent({
          setup: () => () =>
            h(
              QdChartBuilder,
              { datasetId: 1, vizType: 'big_number' },
              {
                'header-actions': (p: { dirty: boolean }) => {
                  dirty.push(p.dirty)
                  return h('span', { 'data-testid': 'host-builder-slot' })
                },
              },
            ),
        }),
        1280,
        760,
      ),
    )
    await expect.element(page.getByTestId('host-builder-slot')).toBeInTheDocument()
    await expect.element(page.getByTestId('qd-input-show_trend')).toBeVisible()
    await new Promise((r) => setTimeout(r, 300))
    expect(dirty.at(-1)).toBe(false)
    await page.getByTestId('qd-input-show_trend').click()
    await expect.poll(() => dirty.at(-1)).toBe(true)
  })

  test('B-13, B-15: preview marks the time column, loads once, groups thousands', async ({
    worker,
  }) => {
    let requests = 0
    worker.events.on('request:start', ({ request }) => {
      if (request.url.endsWith('/chart/data')) requests += 1
    })
    const screen = await render(QdDatasetPreview, { props: { datasetId: 1 } })
    await expect
      .element(screen.getByTestId('qd-preview-rowcount'))
      .toHaveTextContent('5.000 Zeilen')
    await new Promise((r) => setTimeout(r, 300))
    expect(requests).toBe(1)
    expect(textOf(page.getByTestId('qd-column-main-dttm'))).toMatch(/Zeitspalte/)
    await expect.poll(() => document.body.textContent ?? '').toMatch(/von 5\.000 Zeilen/)
    worker.events.removeAllListeners()
  })
})
