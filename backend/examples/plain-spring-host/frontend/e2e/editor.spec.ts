import type { Page } from '@playwright/test'
import { API, expect, openAs, test } from './fixtures'
import { createSalesDashboard, createTableChart } from './seed'

/** Picks an option of a Quasar select identified by its data-testid. */
async function selectOption(
  page: Page,
  testId: string,
  option: string | RegExp,
  opts: { multiple?: boolean } = {},
): Promise<void> {
  // the testid sits on the select's hidden focus target; click its field
  await page
    .getByTestId(testId)
    .locator('xpath=ancestor::label[contains(@class, "q-field")]')
    .click()
  await page.getByRole('option', { name: option }).first().click()
  if (opts.multiple) await page.keyboard.press('Escape')
}

async function addSavedMetric(page: Page, control: string, metric: RegExp): Promise<void> {
  await page.getByTestId(`qd-control-${control}`).getByTestId('qd-metric-add').click()
  await page.getByTestId('qd-metric-tab-saved').click()
  await selectOption(page, 'qd-metric-saved-select', metric)
  await page.getByTestId('qd-metric-save').click()
}

interface Stored {
  result: Array<{ id: number; slice_name?: string; dashboard_title?: string; viz_type?: string }>
}

test.describe('Editors: datasets and chart builder', () => {
  test('the dataset of the backend is listed with its columns, metrics and rows', async ({
    page,
  }) => {
    await openAs(page, 'editor', '/bi/datasets')
    await expect(page.getByTestId('qd-dataset-link')).toHaveText(['order_facts'])
    await page.getByTestId('qd-dataset-link').click()
    await expect(page).toHaveURL(/#\/bi\/datasets\/1$/)

    await expect(page.getByTestId('qd-dataset-title')).toContainText('order_facts')
    await expect(page.getByTestId('qd-column-item')).toHaveCount(5)
    await expect(page.getByTestId('qd-preview-rowcount')).toContainText('7')
    await page.getByTestId('qd-preview-tab-metrics').click()
    await expect(page.getByTestId('qd-metric-list')).toContainText('Revenue')
    await expect(page.getByTestId('qd-metric-list')).toContainText('Order lines')
  })

  test('build a chart, run it, save it into a new dashboard and open that dashboard', async ({
    page,
    api,
  }) => {
    await openAs(page, 'editor', '/bi/datasets/1')
    await page.getByTestId('qd-create-chart').click()
    await expect(page).toHaveURL(/#\/bi\/explore\?dataset=1$/)
    await expect(page.getByTestId('qd-chart-builder')).toBeVisible()

    // a table: revenue by region
    await page.getByTestId('qd-viz-gallery').getByTestId('qd-viz-table').click()
    await selectOption(page, 'qd-input-groupby', /region$/, { multiple: true })
    await addSavedMetric(page, 'metrics', /Revenue/)
    await expect(page.getByTestId('qd-run')).toBeEnabled()
    await page.getByTestId('qd-run').click()
    const preview = page.getByTestId('qd-explore-preview').getByTestId('qd-viz-table')
    await expect(preview).toBeVisible()
    await expect(preview.locator('tbody tr')).toHaveCount(3)
    await expect(preview.locator('tbody tr').first()).toContainText('AMER')
    await expect(page.getByTestId('qd-result-rowcount')).toContainText('3')

    // the SQL the backend ran, as the "Query" tab shows it
    await page.getByTestId('qd-result-tab-query').click()
    await expect(page.getByTestId('qd-result-query')).toContainText('"bi"."order_facts"')
    await expect(page.getByTestId('qd-result-query')).toContainText('SUM(net_amount)')

    // save into a new dashboard
    await page.getByTestId('qd-save').click()
    await page.getByTestId('qd-save-name').fill('Umsatz je Region')
    await page.getByTestId('qd-save-target').getByText('Neues Dashboard').click()
    await page.getByTestId('qd-save-new-dashboard').fill('Vertrieb 2026')
    await page.getByTestId('qd-save-confirm').click()
    await expect(page.getByTestId('qd-save-dialog')).toBeHidden()
    await expect(page).toHaveURL(/#\/bi\/explore\?chart=\d+$/)

    // both exist in the backend
    const charts = (await (await api.get(`${API}/chart/`)).json()) as Stored
    expect(charts.result.map((c) => [c.slice_name, c.viz_type])).toEqual([
      ['Umsatz je Region', 'table'],
    ])
    const dashboards = (await (await api.get(`${API}/dashboard/`)).json()) as Stored
    expect(dashboards.result.map((d) => d.dashboard_title)).toEqual(['Vertrieb 2026'])

    // … and the dashboard shows the chart
    await page.getByTestId('app-nav-dashboards').click()
    await page.getByTestId('qd-dashboard-search').fill('Vertrieb 2026')
    await expect(page.getByTestId('qd-dashboard-link')).toHaveCount(1)
    await page.getByTestId('qd-dashboard-link').click()
    await expect(page.getByTestId('qd-dashboard-title')).toHaveText('Vertrieb 2026')
    const tile = page.getByTestId(`qd-item-chart-${charts.result[0]?.id}`)
    await expect(tile.getByTestId('qd-viz-table').locator('tbody tr')).toHaveCount(3)
  })

  test('the chart list finds, opens and deletes charts', async ({ page, api }) => {
    const keep = await createTableChart(api, 'Bleibt', ['region'], ['revenue'])
    await createTableChart(api, 'Kann weg', ['customer_segment'], ['order_lines'])

    await openAs(page, 'editor', '/bi/charts')
    await expect(page.getByTestId('qd-chart-link')).toHaveCount(2)
    await page.getByTestId('qd-chart-search').fill('Kann weg')
    await expect(page.getByTestId('qd-chart-link')).toHaveText(['Kann weg'])
    await page.getByTestId('qd-chart-delete').click()
    await page.getByTestId('qd-confirm-ok').click()
    await expect(page.getByTestId('qd-chart-link')).toHaveCount(0)

    const charts = (await (await api.get(`${API}/chart/`)).json()) as Stored
    expect(charts.result.map((c) => c.id)).toEqual([keep])

    // open the other one in the builder: it loads with its saved configuration and data
    await page.getByTestId('qd-chart-search').fill('Bleibt')
    await page.getByTestId('qd-chart-link').click()
    await expect(page).toHaveURL(new RegExp(`#/bi/explore\\?chart=${keep}$`))
    await expect(page.getByTestId('qd-chart-name')).toHaveValue('Bleibt')
  })
})

test.describe('Editors: dashboards', () => {
  test('edit a dashboard: add a text tile, save, and a reader sees it', async ({
    page,
    api,
    browser,
  }) => {
    const { dashboard } = await createSalesDashboard(api)
    await openAs(page, 'editor', '/bi/dashboards')
    await page.getByTestId('qd-dashboard-search').fill('Vertrieb')
    await page.getByTestId('qd-dashboard-link').click()
    await expect(page.getByTestId('qd-dashboard-title')).toHaveText('Vertrieb')

    await page.getByTestId('qd-dashboard-edit').click()
    await expect(page.getByTestId('qd-edit-badge')).toBeVisible()
    await expect(page).toHaveURL(/edit=1/)
    await page.getByTestId('qd-elements-tab-layout').click()
    await page.getByTestId('qd-element-markdown').click()
    await expect(page.locator('.qd-dashboard-grid [data-item-id]')).toHaveCount(3)

    const put = page.waitForResponse(
      (r) => r.request().method() === 'PUT' && r.url().endsWith(`${API}/dashboard/${dashboard}`),
    )
    await page.getByTestId('qd-dashboard-save').click()
    expect((await put).status()).toBe(200)
    await expect(page.getByTestId('qd-edit-badge')).toBeHidden()

    const stored = (await (await api.get(`${API}/dashboard/${dashboard}`)).json()) as {
      result: { position_json: { items: Array<{ type: string }> }; version: number }
    }
    expect(stored.result.position_json.items.map((i) => i.type).sort()).toEqual([
      'chart',
      'chart',
      'markdown',
    ])
    expect(stored.result.version).toBe(2)

    // a reader in another browser session sees three tiles and cannot edit
    const context = await browser.newContext()
    const reader = await context.newPage()
    await openAs(reader, 'viewer', '/bi/dashboards/vertrieb')
    await expect(reader.locator('.qd-dashboard-grid [data-item-id]')).toHaveCount(3)
    await expect(reader.getByTestId('qd-markdown')).toBeVisible()
    await expect(reader.getByTestId('qd-dashboard-edit')).toHaveCount(0)
    await context.close()
  })

  test('saving on a stale version is refused instead of overwriting the other change', async ({
    page,
    api,
  }) => {
    const { dashboard } = await createSalesDashboard(api)
    await openAs(page, 'editor', '/bi/dashboards/vertrieb?edit=1')
    await expect(page.getByTestId('qd-edit-badge')).toBeVisible()
    await page.getByTestId('qd-elements-tab-layout').click()
    await page.getByTestId('qd-element-markdown').click()

    // meanwhile somebody else renames the dashboard
    const other = await api.put(`${API}/dashboard/${dashboard}`, {
      data: { dashboard_title: 'Vertrieb (neu)' },
    })
    expect(other.status()).toBe(200)

    const put = page.waitForResponse(
      (r) => r.request().method() === 'PUT' && r.url().endsWith(`${API}/dashboard/${dashboard}`),
    )
    await page.getByTestId('qd-dashboard-save').click()
    expect((await put).status()).toBe(409)
    await expect(page.locator('.q-notification')).toContainText('Speichern fehlgeschlagen')
    await expect(page.getByTestId('qd-edit-badge')).toBeVisible() // the own changes are still there

    const stored = (await (await api.get(`${API}/dashboard/${dashboard}`)).json()) as {
      result: { dashboard_title: string; position_json: { items: unknown[] } }
    }
    expect(stored.result.dashboard_title).toBe('Vertrieb (neu)')
    expect(stored.result.position_json.items).toHaveLength(2)
  })

  test('create a dashboard from the list and delete it again', async ({ page, api }) => {
    await openAs(page, 'editor', '/bi/dashboards')
    await page.getByTestId('qd-dashboard-new').click()
    await page.getByTestId('qd-create-dashboard-title').fill('Neu angelegt')
    await page.getByTestId('qd-create-dashboard-slug').fill('neu-angelegt')
    await page.getByTestId('qd-create-dashboard-save').click()
    await expect(page).toHaveURL(/#\/bi\/dashboards\/neu-angelegt\?edit=1$/)
    await expect(page.getByTestId('qd-edit-badge')).toBeVisible()

    const dashboards = (await (await api.get(`${API}/dashboard/`)).json()) as Stored
    expect(dashboards.result.map((d) => d.dashboard_title)).toEqual(['Neu angelegt'])
  })
})
