import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { API, expect, openAs, test } from './fixtures'
import { createDashboard, createSalesDashboard, createTableChart } from './seed'

/** The rows of the table chart of a dashboard item, cell by cell. */
async function tableRows(page: Page, chartId: number): Promise<string[][]> {
  const rows = page
    .getByTestId(`qd-item-chart-${chartId}`)
    .getByTestId('qd-viz-table')
    .locator('tbody tr')
  return rows.evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => (td.textContent ?? '').trim())),
  )
}

/** "1.900,00" / "1,900.00" → 1900 */
const amount = (text: string) => Number(text.replace(/[^\d]/g, '')) / 100

const bigNumber = (page: Page, chartId: number) =>
  page.getByTestId(`qd-item-chart-${chartId}`).getByTestId('qd-big-number-value')

test.describe('Readers: dashboards', () => {
  test('the reports list shows the published dashboards and opens them', async ({ page, api }) => {
    await createSalesDashboard(api)
    await createDashboard(api, { title: 'Entwurf', slug: 'entwurf', published: false, charts: [] })

    await openAs(page, 'viewer', '/bi/reports')
    await expect(page.getByTestId('app-report-title')).toHaveText(['Vertrieb'])
    await page.getByTestId('app-report-link').click()
    await expect(page).toHaveURL(/#\/bi\/dashboards\/vertrieb/)
    await expect(page.getByTestId('qd-dashboard-title')).toHaveText('Vertrieb')
  })

  test('the charts show the numbers of the reporting table', async ({ page, api }) => {
    const { table, total } = await createSalesDashboard(api)
    await openAs(page, 'viewer', '/bi/dashboards/vertrieb')

    await expect(
      page.getByTestId(`qd-item-chart-${table}`).getByTestId('qd-viz-table'),
    ).toBeVisible()
    await expect.poll(async () => (await tableRows(page, table)).length).toBe(3)
    const rows = (await tableRows(page, table)).map(([region, revenue, lines]) => ({
      region,
      revenue: amount(revenue ?? ''),
      lines: Number(lines),
    }))
    // the demo orders of the backend (DemoData): the cancelled APAC line of 15.00 is not counted
    expect(rows).toEqual([
      { region: 'AMER', revenue: 930, lines: 2 },
      { region: 'APAC', revenue: 485, lines: 2 },
      { region: 'EMEA', revenue: 1900, lines: 3 },
    ])
    await expect(bigNumber(page, total)).toHaveText(/^3[.,]315[.,]00$/)
  })

  test('a reader gets no edit mode', async ({ page, api }) => {
    const { table } = await createSalesDashboard(api)
    await openAs(page, 'viewer', '/bi/dashboards/vertrieb?edit=1')
    await expect(
      page.getByTestId(`qd-item-chart-${table}`).getByTestId('qd-viz-table'),
    ).toBeVisible()
    await expect(page.getByTestId('qd-dashboard-edit')).toHaveCount(0)
    await expect(page.getByTestId('qd-edit-badge')).toHaveCount(0)
    await expect(page.getByTestId('qd-dashboard-save')).toHaveCount(0)
    await expect(page.getByTestId('qd-elements-panel')).toHaveCount(0)
  })

  test('the region filter narrows every chart and survives a reload', async ({ page, api }) => {
    const { table, total } = await createSalesDashboard(api)
    await openAs(page, 'viewer', '/bi/dashboards/vertrieb')
    await expect(bigNumber(page, total)).toHaveText(/^3[.,]315[.,]00$/)

    await page.getByTestId('qd-native-filter-input-NATIVE_FILTER-region').click()
    await expect(page.getByRole('option')).toHaveText(['AMER', 'APAC', 'EMEA'])
    await page.getByRole('option', { name: 'EMEA' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('qd-filter-pending')).toBeVisible()
    await page.getByTestId('qd-filter-apply').click()

    await expect(bigNumber(page, total)).toHaveText(/^1[.,]900[.,]00$/)
    await expect.poll(async () => (await tableRows(page, table)).map((r) => r[0])).toEqual(['EMEA'])
    await expect(
      page.getByTestId(`qd-item-chart-${table}`).getByTestId('qd-filter-indicator-count'),
    ).toHaveText('1')

    // the applied filter is part of the URL, so a reload (or a shared link) keeps it
    await expect(page).toHaveURL(/native_filters=/)
    await page.reload()
    await expect(bigNumber(page, total)).toHaveText(/^1[.,]900[.,]00$/)
    await expect.poll(async () => (await tableRows(page, table)).map((r) => r[0])).toEqual(['EMEA'])
  })

  test('CSV export downloads the rows of a chart', async ({ page, api }) => {
    const { table } = await createSalesDashboard(api)
    await openAs(page, 'viewer', '/bi/dashboards/vertrieb')
    const item = page.getByTestId(`qd-item-chart-${table}`)
    await expect(item.getByTestId('qd-viz-table')).toBeVisible()

    await item.getByTestId('qd-item-menu').click()
    const download = page.waitForEvent('download')
    await page.getByTestId('qd-item-csv').click()
    const file = await download
    expect(file.suggestedFilename()).toMatch(/^umsatz-je-region_\d{8}-\d{6}\.csv$/)
    const content = await readFile(await file.path(), 'utf8')
    expect(content.charCodeAt(0)).toBe(0xfeff) // BOM for spreadsheets
    expect(content.slice(1).split('\r\n').filter(Boolean)).toEqual([
      'region,revenue,order_lines',
      'AMER,930,2',
      'APAC,485,2',
      'EMEA,1900,3',
    ])
  })

  test('"view data" shows the rows behind a chart', async ({ page, api }) => {
    const { total } = await createSalesDashboard(api)
    await openAs(page, 'viewer', '/bi/dashboards/vertrieb')
    const item = page.getByTestId(`qd-item-chart-${total}`)
    await expect(item.getByTestId('qd-viz-big_number')).toBeVisible()
    await item.getByTestId('qd-item-menu').click()
    await page.getByTestId('qd-item-view-data').click()
    const dialog = page.getByTestId('qd-chart-data-dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByTestId('qd-result-table')).toContainText('revenue')
    await expect(dialog.getByTestId('qd-result-table').locator('tbody tr')).toHaveCount(1)
  })

  test('a dashboard that does not exist shows an error, not an empty page', async ({ page }) => {
    await openAs(page, 'viewer', '/bi/dashboards/gibt-es-nicht')
    await expect(page.getByTestId('qd-dashboard-error')).toBeVisible()
    await expect(page.getByTestId('app-user')).toHaveText('viewer') // still logged in: 404 is no 401
  })

  test('a chart on a column the dataset lacks shows its error in the tile', async ({
    page,
    api,
  }) => {
    const broken = await createTableChart(api, 'Kaputt', ['no_such_column'], ['revenue'])
    await createDashboard(api, { title: 'Fehler', slug: 'fehler', charts: [broken] })
    await openAs(page, 'viewer', '/bi/dashboards/fehler')
    const item = page.getByTestId(`qd-item-chart-${broken}`)
    await expect(item.getByTestId('qd-chart-error')).toBeVisible()
    await expect(item.getByTestId('qd-chart-error')).toContainText('no_such_column')
  })
})

test('the reports list says so when nothing is published', async ({ page, api }) => {
  await createDashboard(api, { title: 'Entwurf', slug: 'entwurf', published: false, charts: [] })
  await openAs(page, 'viewer', '/bi/reports')
  await expect(page.getByTestId('app-reports-empty')).toBeVisible()
  expect((await (await api.get(`${API}/dashboard/`)).json()).count).toBe(1)
})
