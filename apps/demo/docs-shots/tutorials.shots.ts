import { fileURLToPath } from 'node:url'
import type { Locator, Page } from '@playwright/test'
import { expect, test } from '../e2e/fixtures'
import { addSavedMetric, runChart, selectOption } from '../e2e/helpers'

/**
 * Executes the step-by-step guides of `docs/benutzerhandbuch/08-anleitungen.md` exactly as written
 * and records their screenshots. A failing step means the guide is out of date.
 */
const OUT = fileURLToPath(new URL('../../../docs/benutzerhandbuch/bilder/', import.meta.url))

async function shot(target: Page | Locator, name: string): Promise<void> {
  const page = 'goto' in target ? target : target.page()
  // toasts ("… gespeichert") would cover parts of the picture
  await expect(page.locator('.q-notification')).toHaveCount(0, { timeout: 15_000 })
  await page.waitForTimeout(300)
  await target.screenshot({ path: `${OUT}${name}.png`, animations: 'disabled' })
}

async function newChart(page: Page, dataset: string, vizType: string): Promise<void> {
  await page.getByTestId('demo-nav-explore').click()
  await expect(page.getByTestId('qd-chart-builder')).toBeVisible()
  await selectOption(page, 'qd-dataset-select', dataset)
  await page.getByTestId('qd-viz-gallery').getByTestId(`qd-viz-${vizType}`).click()
  // the builder keeps the last selected tab
  await page.getByRole('tab', { name: 'Daten' }).click()
}

async function save(
  page: Page,
  name: string,
  target: { newDashboard?: string; dashboard?: string } = {},
  shotName?: string,
): Promise<void> {
  await page.getByTestId('qd-save').click()
  const dialog = page.getByTestId('qd-save-dialog')
  await page.getByTestId('qd-save-name').fill(name)
  if (target.newDashboard) {
    await dialog.getByText('Neues Dashboard', { exact: true }).click()
    await page.getByTestId('qd-save-new-dashboard').fill(target.newDashboard)
  }
  if (target.dashboard) {
    await dialog.getByText('Bestehendes Dashboard', { exact: true }).click()
    await selectOption(page, 'qd-save-dashboard', target.dashboard)
  }
  if (shotName) await shot(dialog, shotName)
  await page.getByTestId('qd-save-confirm').click()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/\/explore\?chart=\d+/)
}

test('Anleitungen 1–4', async ({ page, db }) => {
  test.setTimeout(120_000)
  await page.goto('/')

  // --- Anleitung 1: Umsatz je Region als Balkendiagramm --------------------------------------
  await newChart(page, 'sales', 'bar')
  await selectOption(page, 'qd-input-x_axis', /region$/)
  await addSavedMetric(page, 'metrics', /Total revenue/)
  await selectOption(page, 'qd-orderby-key', 'total_revenue')
  await runChart(page, 'bar')
  await page.getByRole('tab', { name: 'Anpassen' }).click()
  await page.getByTestId('qd-input-show_value').click()
  await shot(page, 'anleitung1-balken')
  await save(page, 'Umsatz je Region', { newDashboard: 'Mein Vertrieb' }, 'anleitung1-speichern')
  const dashboard = [...db.dashboards.values()].find((d) => d.dashboard_title === 'Mein Vertrieb')
  expect(dashboard).toBeDefined()

  // --- Anleitung 2: Monatsumsatz im Vergleich zum Vorjahresmonat ------------------------------
  await newChart(page, 'sales', 'big_number')
  await addSavedMetric(page, 'metric', /Total revenue/)
  await selectOption(page, 'qd-input-time_grain_sqla', 'Monat')
  await page.getByTestId('qd-input-compare_lag').fill('12')
  await runChart(page, 'big_number')
  await expect(page.getByTestId('qd-explore-preview')).toContainText('12 Perioden davor')
  await shot(page.getByTestId('qd-explore-preview'), 'anleitung2-big-number')
  await save(page, 'Umsatz ggü. Vorjahresmonat', { dashboard: 'Mein Vertrieb' })

  // --- Anleitung 3: Gehälter nach Abteilung und Stufe -----------------------------------------
  await newChart(page, 'employees', 'heatmap')
  await selectOption(page, 'qd-input-x_axis', /department$/)
  await selectOption(page, 'qd-input-y_axis', /level$/)
  await addSavedMetric(page, 'metric', /Avg\. salary/)
  await runChart(page, 'heatmap')
  await page.getByRole('tab', { name: 'Anpassen' }).click()
  await page.getByTestId('qd-input-show_values').click()
  await shot(
    page.getByTestId('qd-explore-preview').getByTestId('qd-viz-heatmap'),
    'anleitung3-heatmap',
  )
  await save(page, 'Gehalt Abteilung × Stufe')

  // --- Anleitung 4: Dashboard ausbauen ---------------------------------------------------------
  await page.getByTestId('demo-nav-dashboards').click()
  await page.getByRole('link', { name: 'Mein Vertrieb' }).click()
  await expect(page.getByTestId('qd-dashboard-title')).toHaveText('Mein Vertrieb')
  await page.getByTestId('qd-dashboard-edit').click()
  // native filter "Region" first: saving filters while the layout has unsaved changes triggers
  // a false "unsaved changes" prompt (see FAQ)
  await page.getByTestId('qd-dashboard-manage-filters').click()
  await page.getByTestId('qd-filter-config-add').click()
  await page.getByTestId('qd-filter-config-name').fill('Region')
  await page.getByTestId('qd-filter-config-column').click()
  await page.getByRole('option', { name: 'region', exact: true }).click()
  await shot(page.getByTestId('qd-filter-config'), 'anleitung4-filter')
  await page.getByTestId('qd-filter-config-save').click()
  await expect(page.getByTestId('qd-filter-config')).toBeHidden()
  // text block
  await page.getByTestId('qd-elements-tab-layout').click()
  await page.getByTestId('qd-element-markdown').click()
  await page.getByTestId('qd-markdown-edit').click()
  await page
    .getByTestId('qd-markdown-input')
    .fill('## Mein Vertrieb\n\nUmsatz nach Region und Produktlinie. **Filter links** wählen.')
  await page.getByTestId('qd-markdown-apply').click()
  // existing chart
  await page.getByTestId('qd-elements-tab-charts').click()
  await page.getByTestId('qd-element-chart-3').click()
  await expect(page.getByTestId('qd-item-chart-3').getByTestId('qd-viz-pie')).toBeVisible()
  await shot(page, 'anleitung4-bearbeiten')
  // arrange with the keyboard: big number and text block to the top right, pie below them
  const gridItem = (selector: string) =>
    page.locator(`.qd-dashboard-grid [data-item-id${selector}]`)
  const chartId = (name: string) => [...db.charts.values()].find((c) => c.slice_name === name)!.id
  const press = async (key: string, times: number) => {
    for (let n = 0; n < times; n += 1) await page.keyboard.press(key)
  }
  const bigNumber = gridItem(`="chart-${chartId('Umsatz ggü. Vorjahresmonat')}"`)
  await bigNumber.focus()
  await press('ArrowRight', 6)
  await expect(bigNumber).toHaveAttribute('data-x', '6')
  const text = gridItem('^="markdown"')
  await text.focus()
  await page.keyboard.press('Shift+ArrowLeft')
  await press('ArrowRight', 9)
  await expect(text).toHaveAttribute('data-x', '9')
  const pie = gridItem('="chart-3"')
  await pie.focus()
  await press('ArrowRight', 6)
  await expect(pie).toHaveAttribute('data-x', '6')
  await page.waitForTimeout(500)
  await shot(page, 'anleitung4-angeordnet')
  await page.getByTestId('qd-dashboard-save').click()
  await expect(page.getByTestId('qd-edit-badge')).toHaveCount(0)
  // use the filter
  const regionFilter = page.locator('[data-testid^="qd-native-filter-input-"]').first()
  await regionFilter.click()
  await page.getByRole('option', { name: 'EMEA' }).click()
  await page.keyboard.press('Escape')
  await page.getByTestId('qd-filter-apply').click()
  await expect(page.locator('[data-testid="qd-filter-indicator-count"]').first()).toBeVisible()
  await expect(page.locator('.q-notification')).toHaveCount(0, { timeout: 15_000 })
  await page.waitForTimeout(800)
  await shot(page, 'anleitung4-dashboard')

  const saved = [...db.dashboards.values()].find((d) => d.dashboard_title === 'Mein Vertrieb')!
  expect(saved.position_json.items.map((i) => i.type).sort()).toEqual([
    'chart',
    'chart',
    'chart',
    'markdown',
  ])
  expect(saved.json_metadata.native_filter_configuration).toHaveLength(1)
})
