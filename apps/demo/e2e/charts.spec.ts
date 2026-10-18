import type { Page } from '@playwright/test'
import { attachStep, expect, test } from './fixtures'
import { addAdhocMetric, addSavedMetric, runChart, saveChart, selectOption } from './helpers'

interface VizCase {
  id: string
  type: string
  /** Configures the required controls after the viz type was chosen. */
  configure: (page: Page) => Promise<void>
}

/** E-02…E-09: one case per viz type (extended per phase). */
const CASES: VizCase[] = [
  {
    id: 'E-02',
    type: 'table',
    configure: async (page) => {
      await selectOption(page, 'qd-input-groupby', /region$/, { multiple: true })
      await addAdhocMetric(page, 'metrics', /COUNT\(\*\)/)
    },
  },
  {
    id: 'E-03',
    type: 'big_number',
    configure: async (page) => {
      await addSavedMetric(page, 'metric', /Total revenue/)
    },
  },
  {
    id: 'E-04',
    type: 'bar',
    configure: async (page) => {
      await selectOption(page, 'qd-input-x_axis', /region$/)
      await addSavedMetric(page, 'metrics', /Total revenue/)
      await selectOption(page, 'qd-input-series', /channel$/)
    },
  },
  {
    id: 'E-05',
    type: 'line',
    configure: async (page) => {
      await selectOption(page, 'qd-input-x_axis', /order_date$/)
      await addSavedMetric(page, 'metrics', /Count/)
      await selectOption(page, 'qd-input-time_grain_sqla', 'Monat')
    },
  },
  {
    id: 'E-06',
    type: 'pie',
    configure: async (page) => {
      await selectOption(page, 'qd-input-groupby', /product_line$/)
      await addSavedMetric(page, 'metric', /Total revenue/)
    },
  },
  {
    id: 'E-07',
    type: 'scatter',
    configure: async (page) => {
      await addAdhocMetric(page, 'x_metric', /quantity$/)
      await addSavedMetric(page, 'y_metric', /Total revenue/)
      await selectOption(page, 'qd-input-entity', /country$/)
    },
  },
  {
    id: 'E-08',
    type: 'heatmap',
    configure: async (page) => {
      await selectOption(page, 'qd-input-x_axis', /product_line$/)
      await selectOption(page, 'qd-input-y_axis', /region$/)
      await addSavedMetric(page, 'metric', /Count/)
    },
  },
  {
    id: 'E-09',
    type: 'pivot_table',
    configure: async (page) => {
      await selectOption(page, 'qd-input-groupbyRows', /region$/, { multiple: true })
      await selectOption(page, 'qd-input-groupbyColumns', /channel$/, { multiple: true })
      await addSavedMetric(page, 'metrics', /Avg\. order value/)
    },
  },
]

test.describe('Chart builder: create every viz type', () => {
  for (const c of CASES) {
    test(`${c.id}: create ${c.type} chart, run, save and find it in the list`, async ({
      page,
      db,
    }, testInfo) => {
      await page.goto('/explore?dataset=1')
      await expect(page.getByTestId('qd-chart-builder')).toBeVisible()
      await page.getByTestId('qd-viz-gallery').getByTestId(`qd-viz-${c.type}`).click()
      await c.configure(page)
      await runChart(page, c.type)
      await attachStep(page, testInfo, 'configured')

      const name = `E2E ${c.type}`
      await saveChart(page, name)
      expect(
        [...db.charts.values()].some((ch) => ch.slice_name === name && ch.viz_type === c.type),
      ).toBe(true)
      const saved = [...db.charts.values()].find((ch) => ch.slice_name === name)!
      expect(saved.query_context?.queries.length).toBeGreaterThan(0)

      await page.getByTestId('demo-nav-charts').click()
      await page.getByTestId('qd-chart-search').fill(name)
      await expect(page.getByTestId('qd-chart-link')).toHaveCount(1)
      await expect(page.getByTestId('qd-chart-link')).toHaveText(name)
      await attachStep(page, testInfo, 'listed')
    })
  }
})

test('chart list: duplicate and delete with confirmation', async ({ page, db }) => {
  await page.goto('/charts')
  await page.getByTestId('qd-chart-search').fill('Bounce Rate by Page')
  await expect(page.getByTestId('qd-chart-link')).toHaveCount(1)
  await page.getByTestId('qd-chart-duplicate').click()
  await expect(page.getByTestId('qd-chart-link')).toHaveCount(2)
  expect(
    [...db.charts.values()].some((c) => c.slice_name === 'Kopie von Bounce Rate by Page'),
  ).toBe(true)
  await page
    .getByRole('row', { name: /Kopie von Bounce Rate by Page/ })
    .getByTestId('qd-chart-delete')
    .click()
  await page.getByTestId('qd-confirm-ok').click()
  await expect(page.getByTestId('qd-chart-link')).toHaveCount(1)
  expect(
    [...db.charts.values()].some((c) => c.slice_name === 'Kopie von Bounce Rate by Page'),
  ).toBe(false)
})
