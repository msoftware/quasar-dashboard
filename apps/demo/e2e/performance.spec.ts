import type { Chart, GridLayoutItem } from '@jentsch/quasar-dashboard'
import { expect, test } from './fixtures'

test.use({ latencyMs: 150 })

interface Timing {
  start: number
  firstChartMs: number | null
  allChartsMs: number | null
}

declare global {
  interface Window {
    __qdPerf?: Timing
  }
}

test.describe('Performance (NFR-4)', () => {
  test('dashboard with 12 charts: first chart < 1.5 s, all charts < 4 s', async ({
    page,
    db,
  }, testInfo) => {
    // 10 seed charts + 2 copies, laid out 4 × 3 so that every item is in the viewport
    for (const source of [1, 2]) {
      const id = db.nextId('charts')
      const copy: Chart = {
        ...structuredClone(db.charts.get(source)!),
        id,
        slice_name: `Copy ${id}`,
      }
      db.charts.set(id, copy)
    }
    const chartIds = [...db.charts.keys()].slice(0, 12)
    expect(chartIds).toHaveLength(12)
    const dashboard = db.dashboards.get(3)!
    dashboard.position_json = {
      ...dashboard.position_json,
      items: chartIds.map((id) => ({ id: `chart-${id}`, type: 'chart', chartId: id })),
      layout: chartIds.map((id, n): GridLayoutItem => ({
        i: `chart-${id}`,
        x: (n % 4) * 3,
        y: Math.floor(n / 4) * 4,
        w: 3,
        h: 4,
      })),
    }
    dashboard.charts = chartIds

    // Warm-up: the Vite dev server serves unbundled modules (a production build does not). Every
    // viz type is loaded once, then the dashboard is opened by in-app navigation, so the
    // measurement covers the library's work: API round trips (150 ms latency each) + rendering.
    await page.goto('/dashboards/sales-overview')
    for (const [item, viz] of [
      ['chart-7', 'heatmap'],
      ['chart-8', 'pivot_table'],
      ['chart-5', 'table'],
    ]) {
      await page.getByTestId(`qd-item-${item}`).scrollIntoViewIfNeeded()
      await expect(page.getByTestId(`qd-viz-${viz}`)).toBeVisible()
    }
    await page.getByTestId('demo-nav-dashboards').click()
    const link = page.getByTestId('qd-dashboard-card-3').getByTestId('qd-dashboard-link')
    await expect(link).toBeVisible()

    // measured in the page: from the click to the first / twelfth rendered viz
    await page.evaluate(() => {
      const perf: Timing = { start: 0, firstChartMs: null, allChartsMs: null }
      window.__qdPerf = perf
      document.addEventListener('click', () => (perf.start = performance.now()), {
        capture: true,
        once: true,
      })
      const observer = new MutationObserver(() => {
        if (!perf.start) return
        const n = document.querySelectorAll('.qd-dashboard-grid [data-testid^="qd-viz-"]').length
        if (n > 0 && perf.firstChartMs === null) perf.firstChartMs = performance.now() - perf.start
        if (n >= 12) {
          perf.allChartsMs = performance.now() - perf.start
          observer.disconnect()
        }
      })
      observer.observe(document.body, { childList: true, subtree: true })
    })
    await link.click()
    await expect(page.locator('.qd-dashboard-grid [data-testid^="qd-viz-"]')).toHaveCount(12)
    const timing = await page.evaluate(() => window.__qdPerf!)

    await testInfo.attach('timing.json', {
      body: JSON.stringify({ ...timing, latencyMs: 150 }, null, 2),
      contentType: 'application/json',
    })
    console.log(
      `NFR-4: first chart ${Math.round(timing.firstChartMs ?? -1)} ms, all ${Math.round(timing.allChartsMs ?? -1)} ms`,
    )
    expect(timing.firstChartMs).not.toBeNull()
    expect(timing.firstChartMs!).toBeLessThan(1500)
    expect(timing.allChartsMs!).toBeLessThan(4000)
  })
})
