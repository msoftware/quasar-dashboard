import { fileURLToPath } from 'node:url'
import type { Locator, Page } from '@playwright/test'
import { expect, test } from '../e2e/fixtures'
import { addSavedMetric, runChart, selectOption } from '../e2e/helpers'

/** Target folder of the user guide images. */
const OUT = fileURLToPath(new URL('../../../docs/benutzerhandbuch/bilder/', import.meta.url))

async function shot(target: Page | Locator, name: string): Promise<void> {
  await target.screenshot({ path: `${OUT}${name}.png`, animations: 'disabled' })
}

/** Waits until nothing in the viewport is loading (dashboard items below the fold load lazily). */
async function settled(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll('[data-testid="qd-loading"], .qd-loading-overlay')].filter(
            (e) => {
              const r = e.getBoundingClientRect()
              return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight
            },
          ).length,
      ),
    )
    .toBe(0)
  await page.waitForTimeout(300)
}

test.describe('Benutzerhandbuch', () => {
  test('Start und Navigation', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('demo-tile-datasets')).toBeVisible()
    await shot(page, 'start')
  })

  test('Datasets', async ({ page }) => {
    await page.goto('/datasets')
    await expect(page.getByTestId('qd-dataset-link')).toHaveCount(4)
    await settled(page)
    await shot(page, 'datasets-liste')

    await page.goto('/datasets/1')
    await expect(page.getByTestId('qd-preview-rowcount')).toBeVisible()
    await settled(page)
    await shot(page, 'dataset-sales')
    await page.getByTestId('qd-preview-tab-metrics').click()
    await page.waitForTimeout(400)
    await shot(page.getByTestId('qd-metric-list'), 'dataset-sales-metriken')
  })

  test('Chart-Liste', async ({ page }) => {
    await page.goto('/charts')
    await expect(page.getByTestId('qd-chart-link').first()).toBeVisible()
    await settled(page)
    await shot(page, 'charts-liste')
  })

  test('Chart-Builder: Aufbau, Metriken, Filter, Zeit, Ergebnis', async ({ page }) => {
    await page.goto('/explore?dataset=1')
    await expect(page.getByTestId('qd-chart-builder')).toBeVisible()
    await settled(page)
    await shot(page, 'builder-neu')

    await page.getByTestId('qd-viz-gallery').getByTestId('qd-viz-bar').click()
    await selectOption(page, 'qd-input-x_axis', /region$/)
    await addSavedMetric(page, 'metrics', /Total revenue/)
    await selectOption(page, 'qd-input-series', /channel$/)
    await runChart(page, 'bar')
    await settled(page)
    await shot(page, 'builder-balken')

    // metric editor: ad hoc
    await page.getByTestId('qd-control-metrics').getByTestId('qd-metric-add').click()
    await selectOption(page, 'qd-metric-column', /quantity$/)
    await page.waitForTimeout(300)
    await shot(page.getByRole('dialog'), 'metrik-editor-einfach')
    await page.getByTestId('qd-metric-tab-saved').click()
    await page.waitForTimeout(300)
    await shot(page.getByRole('dialog'), 'metrik-editor-gespeichert')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)

    // filter editor
    await page.getByTestId('qd-filter-add').click()
    await selectOption(page, 'qd-filter-column', /country$/)
    await selectOption(page, 'qd-filter-operator', /^IN · in$/)
    await page
      .getByTestId('qd-filter-value')
      .locator('xpath=ancestor::label[contains(@class, "q-field")]')
      .click()
    await page.getByRole('option', { name: 'Germany' }).click()
    await page.getByRole('option', { name: 'France' }).click()
    await page.keyboard.press('Tab')
    await page.waitForTimeout(300)
    await shot(page.getByRole('dialog'), 'filter-editor')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)

    // time range picker
    await page.getByTestId('qd-time-range').click()
    await page.getByTestId('qd-time-range-mode-last').click()
    await page.waitForTimeout(300)
    await shot(page.getByTestId('qd-time-range-menu'), 'zeitbereich-letzte')
    await page.getByTestId('qd-time-range-mode').getByText('Erweitert').click()
    await page.getByTestId('qd-time-range-start').fill('6 months ago')
    await page.getByTestId('qd-time-range-end').fill('today')
    await page.waitForTimeout(400)
    await shot(page.getByTestId('qd-time-range-menu'), 'zeitbereich-erweitert')
    await page.getByTestId('qd-time-range-cancel').click()

    // stale preview after a data change
    await selectOption(page, 'qd-input-series', /product_line$/)
    await expect(page.getByTestId('qd-stale')).toBeVisible()
    await shot(page.getByTestId('qd-explore-preview'), 'builder-veraltet')
    await page.getByTestId('qd-run').click()
    await settled(page)

    // result pane tabs
    await page.getByTestId('qd-result-tab-query').click()
    await expect(page.getByTestId('qd-result-query')).toBeVisible()
    await shot(page.getByTestId('qd-result-pane'), 'ergebnis-query')

    // save dialog
    await page.getByTestId('qd-save').click()
    await page.getByTestId('qd-save-name').fill('Umsatz je Region und Kanal')
    await page.waitForTimeout(300)
    await shot(page.getByTestId('qd-save-dialog'), 'speichern-dialog')
  })

  test('Chart-Builder: Tab Anpassen mit Hilfetext', async ({ page }) => {
    await page.goto('/explore?chart=3')
    await expect(page.getByTestId('qd-explore-preview').getByTestId('qd-viz-pie')).toBeVisible()
    await page.getByRole('tab', { name: 'Anpassen' }).click()
    await page.waitForTimeout(400)
    await settled(page)
    await shot(page, 'builder-anpassen')
  })

  const types: Array<[number, string]> = [
    [5, 'table'],
    [4, 'big_number'],
    [1, 'bar'],
    [2, 'line'],
    [3, 'pie'],
    [6, 'scatter'],
    [7, 'heatmap'],
    [8, 'pivot_table'],
  ]
  for (const [id, type] of types) {
    test(`Visualisierung ${type}`, async ({ page }) => {
      // wider preview, only the chart itself
      await page.setViewportSize({ width: 1700, height: 950 })
      await page.goto(`/explore?chart=${id}`)
      const viz = page.getByTestId('qd-explore-preview').getByTestId(`qd-viz-${type}`)
      await expect(viz).toBeVisible()
      await settled(page)
      await shot(viz, `viz-${type}`)
    })
  }

  test('Dashboard-Liste und neues Dashboard', async ({ page }) => {
    await page.goto('/dashboards')
    await expect(page.getByTestId('qd-dashboard-card-1')).toBeVisible()
    await settled(page)
    await shot(page, 'dashboards-liste')
    await page.getByTestId('qd-dashboard-new').click()
    await page.getByTestId('qd-create-dashboard-title').fill('Vertrieb EMEA')
    await page.waitForTimeout(300)
    await shot(page.getByRole('dialog'), 'dashboard-neu-dialog')
  })

  test('Dashboard ansehen: Filter, Menü, Auto-Refresh', async ({ page }) => {
    await page.goto('/dashboards/sales-overview')
    await expect(page.getByTestId('qd-item-chart-1').getByTestId('qd-viz-bar')).toBeVisible()
    await settled(page)
    await shot(page, 'dashboard-ansicht')
    // whole dashboard: scroll through it once so that every lazily loaded chart renders
    const items = page.locator('.qd-dashboard-grid [data-item-id]')
    for (let i = 0; i < (await items.count()); i += 1) await items.nth(i).scrollIntoViewIfNeeded()
    await expect(page.getByTestId('qd-loading')).toHaveCount(0)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(500)
    await page.screenshot({
      path: `${OUT}dashboard-ganz.png`,
      fullPage: true,
      animations: 'disabled',
    })

    // native filter: choose a region, pending hint
    await page.getByTestId('qd-native-filter-input-NATIVE_FILTER-region').click()
    await page.getByRole('option', { name: 'EMEA' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('qd-filter-pending')).toBeVisible()
    await shot(page.getByTestId('qd-filter-bar'), 'filterleiste-ausstehend')
    await page.getByTestId('qd-filter-apply').click()
    await settled(page)
    await page.getByTestId('qd-item-chart-1').getByTestId('qd-filter-indicator-count').hover()
    await page.waitForTimeout(500)
    await shot(page, 'dashboard-gefiltert')

    // chart item menu
    await page.mouse.move(0, 0)
    await page.getByTestId('qd-item-chart-1').getByTestId('qd-item-menu').click()
    await page.waitForTimeout(300)
    await shot(page, 'chart-menue')
    await page.keyboard.press('Escape')

    // auto refresh menu
    await page.getByTestId('qd-refresh-interval').click()
    await page.waitForTimeout(300)
    await shot(page, 'auto-refresh-menue')
    await page.keyboard.press('Escape')

    // header menu
    await page.getByTestId('qd-dashboard-menu').click()
    await page.waitForTimeout(300)
    await shot(page, 'dashboard-menue')
  })

  test('Dashboard bearbeiten', async ({ page }) => {
    await page.goto('/dashboards/sales-overview?edit=1')
    await expect(page.getByTestId('qd-elements-panel')).toBeVisible()
    await settled(page)
    await shot(page, 'bearbeiten')

    await page.getByTestId('qd-markdown').first().dblclick()
    await expect(page.getByTestId('qd-markdown-input')).toBeVisible()
    await page.waitForTimeout(300)
    await shot(page.getByRole('dialog'), 'markdown-editor')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await page.getByTestId('qd-dashboard-menu').click()
    await page.getByTestId('qd-dashboard-properties').click()
    await expect(page.getByTestId('qd-properties-dialog')).toBeVisible()
    await page.waitForTimeout(300)
    await shot(page.getByTestId('qd-properties-dialog'), 'eigenschaften-dialog')
    await page.keyboard.press('Escape')

    await page.getByTestId('qd-dashboard-manage-filters').click()
    await expect(page.getByTestId('qd-filter-config')).toBeVisible()
    await page.waitForTimeout(400)
    await shot(page.getByTestId('qd-filter-config'), 'filter-verwalten')
  })

  test('Leeres Dashboard und Elemente hinzufügen', async ({ page }) => {
    await page.goto('/dashboards/empty')
    await expect(page.getByTestId('qd-dashboard-empty')).toBeVisible()
    await page.getByTestId('qd-dashboard-edit').click()
    await page.getByTestId('qd-element-chart-1').click()
    await page.getByTestId('qd-element-chart-4').click()
    await expect(page.getByTestId('qd-item-chart-1').getByTestId('qd-viz-bar')).toBeVisible()
    await settled(page)
    await shot(page, 'dashboard-elemente-hinzugefuegt')
  })

  test('Spielwiese und Dunkelmodus', async ({ page }) => {
    await page.goto('/playground')
    await expect(page.getByTestId('demo-playground-pivot_table')).toBeVisible()
    await settled(page)
    await shot(page, 'spielwiese')
    await page.goto('/dashboards/web-traffic')
    await expect(page.getByTestId('qd-item-chart-9').getByTestId('qd-viz-line')).toBeVisible()
    await page.getByTestId('demo-dark-toggle').click()
    await settled(page)
    await shot(page, 'dunkelmodus')
  })
})
