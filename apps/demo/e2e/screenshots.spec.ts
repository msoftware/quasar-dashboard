import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/** Visual regression: one `toHaveScreenshot` per main page (viewport 1440 × 900, UTC, de-DE). */
const PAGES: Array<{ name: string; path: string; ready: (page: Page) => Promise<void> }> = [
  {
    name: 'home',
    path: '/',
    ready: (p) => expect(p.getByTestId('demo-tile-datasets')).toBeVisible(),
  },
  {
    name: 'datasets',
    path: '/datasets',
    ready: (p) => expect(p.getByTestId('qd-dataset-table')).toContainText('sales'),
  },
  {
    name: 'dataset-preview',
    path: '/datasets/1',
    ready: (p) => expect(p.getByTestId('qd-preview-rowcount')).toHaveText('5.000 Zeilen'),
  },
  {
    name: 'charts',
    path: '/charts',
    ready: (p) => expect(p.getByTestId('qd-chart-table')).toContainText('Revenue by Region'),
  },
  {
    name: 'chart-builder',
    path: '/explore?chart=1',
    ready: (p) =>
      expect(p.getByTestId('qd-explore-preview').getByTestId('qd-viz-bar')).toBeVisible(),
  },
  {
    name: 'dashboards',
    path: '/dashboards',
    ready: (p) => expect(p.getByTestId('qd-dashboard-cards')).toContainText('Sales Overview'),
  },
  {
    name: 'dashboard',
    path: '/dashboards/sales-overview',
    ready: async (p) => {
      // items in (or near) the viewport; the ones further down load lazily on scroll
      for (const id of [4, 1, 2, 3, 6]) {
        const item = p.getByTestId(`qd-item-chart-${id}`)
        await expect(item.locator('[data-testid^="qd-viz-"]')).toBeVisible()
        await expect(item.getByTestId('qd-loading')).toHaveCount(0)
      }
    },
  },
  {
    name: 'playground',
    path: '/playground',
    ready: (p) => expect(p.getByTestId('qd-viz-pivot_table')).toBeVisible(),
  },
]

test.describe('Main pages (visual regression)', () => {
  for (const entry of PAGES) {
    test(`${entry.name} looks as before`, async ({ page }) => {
      await page.goto(entry.path)
      await entry.ready(page)
      await expect(page).toHaveScreenshot(`${entry.name}.png`, {
        mask: [page.getByTestId('qd-last-refreshed')],
      })
    })
  }
})
