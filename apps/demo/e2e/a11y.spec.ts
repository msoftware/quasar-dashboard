import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

const PAGES: Array<{ name: string; path: string; ready: (page: Page) => Promise<void> }> = [
  {
    name: 'home',
    path: '/',
    ready: (p) => expect(p.getByTestId('demo-tile-datasets')).toBeVisible(),
  },
  {
    name: 'datasets',
    path: '/datasets',
    ready: (p) => expect(p.getByTestId('qd-dataset-table')).toBeVisible(),
  },
  {
    name: 'dataset preview',
    path: '/datasets/1',
    ready: (p) => expect(p.getByTestId('qd-preview-rowcount')).toHaveText('5.000 Zeilen'),
  },
  {
    name: 'charts',
    path: '/charts',
    ready: (p) => expect(p.getByTestId('qd-chart-table')).toBeVisible(),
  },
  {
    name: 'chart builder',
    path: '/explore?chart=1',
    ready: (p) =>
      expect(p.getByTestId('qd-explore-preview').getByTestId('qd-viz-bar')).toBeVisible(),
  },
  {
    name: 'dashboards',
    path: '/dashboards',
    ready: (p) => expect(p.getByTestId('qd-dashboard-cards')).toBeVisible(),
  },
  {
    name: 'dashboard',
    path: '/dashboards/sales-overview',
    ready: async (p) => {
      await expect(p.getByTestId('qd-viz-bar')).toBeVisible()
      await expect(p.getByTestId('qd-viz-pie')).toBeVisible()
    },
  },
  {
    name: 'dashboard edit mode',
    path: '/dashboards/sales-overview?edit=1',
    ready: (p) => expect(p.getByTestId('qd-elements-panel')).toBeVisible(),
  },
  {
    name: 'playground',
    path: '/playground',
    ready: (p) => expect(p.getByTestId('qd-viz-pivot_table')).toBeVisible(),
  },
]

test.describe('E-20: accessibility (axe)', () => {
  for (const entry of PAGES) {
    for (const dark of [false, true]) {
      test(`${entry.name}${dark ? ' (dark)' : ''} has no serious or critical violations`, async ({
        page,
      }, testInfo) => {
        await page.goto(entry.path)
        await entry.ready(page)
        if (dark) {
          await page.getByTestId('demo-dark-toggle').click()
          await expect(page.locator('body')).toHaveClass(/body--dark/)
        }
        // color transitions must have finished before contrast is measured (WebKit is slower)
        await page.evaluate(() =>
          Promise.all(
            document
              .getAnimations()
              // finite CSS transitions only (skeletons/spinners animate forever)
              .filter((a) => a instanceof CSSTransition)
              .map((a) => a.finished.catch(() => null)),
          ),
        )
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          // canvas charts are described via aria-label and the "Daten anzeigen" table alternative
          .exclude('canvas')
          .analyze()
        const blocking = results.violations.filter(
          (v) => v.impact === 'serious' || v.impact === 'critical',
        )
        await testInfo.attach('axe-results.json', {
          body: JSON.stringify(results.violations, null, 2),
          contentType: 'application/json',
        })
        expect(
          blocking.map((v) => ({
            id: v.id,
            impact: v.impact,
            nodes: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
          })),
        ).toEqual([])
      })
    }
  }
})
