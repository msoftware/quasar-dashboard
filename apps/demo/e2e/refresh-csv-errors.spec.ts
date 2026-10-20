import { readFile } from 'node:fs/promises'
import { scenarios } from '@jentsch/mock-backend/playwright'
import { attachStep, captureChartData, expect, test } from './fixtures'

test.describe('Auto refresh, CSV export, error handling', () => {
  test('E-13: auto refresh every 10 s sends new forced /chart/data requests', async ({
    page,
  }, testInfo) => {
    await page.clock.install({ time: new Date('2026-06-30T08:00:00Z') })
    const bodies = captureChartData(page)
    await page.goto('/dashboards/web-traffic')
    await expect(page.getByTestId('qd-viz-line')).toBeVisible()
    await expect(page.getByTestId('qd-viz-bar')).toBeVisible()
    // the dashboard default is 30 s – switch to 10 s for this session
    await expect(page.getByTestId('qd-refresh-interval')).toContainText('30 Sekunden')
    await page.getByTestId('qd-refresh-interval').click()
    await page.getByTestId('qd-refresh-option-10').click()
    await expect(page.getByTestId('qd-refresh-interval')).toContainText('10 Sekunden')

    const initial = bodies.length
    await page.clock.runFor(10_500)
    await expect.poll(() => bodies.length).toBe(initial + 2)
    expect(bodies.slice(initial).every((b) => b.force === true)).toBe(true)
    await page.clock.runFor(10_000)
    await expect.poll(() => bodies.length).toBe(initial + 4)
    await expect(page.getByTestId('qd-last-refreshed')).toContainText('Zuletzt aktualisiert')
    await attachStep(page, testInfo, 'refreshed')

    // "Nicht aktualisieren" stops the cycle
    await page.getByTestId('qd-refresh-interval').click()
    await page.getByTestId('qd-refresh-option-0').click()
    const stopped = bodies.length
    await page.clock.runFor(30_000)
    expect(bodies.length).toBe(stopped)
  })

  test('E-14: CSV export of a chart item downloads the current query with BOM and header row', async ({
    page,
  }, testInfo) => {
    await page.goto('/dashboards/sales-overview')
    await expect(page.getByTestId('qd-viz-bar')).toBeVisible()
    // an active native filter is part of the exported query
    await page.getByTestId('qd-native-filter-input-NATIVE_FILTER-region').click()
    await page.getByRole('option', { name: 'EMEA' }).click()
    await page.keyboard.press('Escape')
    await page.getByTestId('qd-filter-apply').click()
    await expect(
      page.getByTestId('qd-item-chart-1').getByTestId('qd-filter-indicator-count'),
    ).toHaveText('1')

    await page.getByTestId('qd-item-chart-1').getByTestId('qd-item-menu').click()
    const download = page.waitForEvent('download')
    await page.getByTestId('qd-item-csv').click()
    const file = await download
    expect(file.suggestedFilename()).toMatch(/^revenue-by-region_\d{8}-\d{6}\.csv$/)
    const buffer = await readFile((await file.path())!)
    expect([...buffer.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const lines = buffer.subarray(3).toString('utf8').trim().split('\r\n')
    expect(lines[0]).toBe('region,total_revenue')
    expect(lines.slice(1)).toHaveLength(1)
    expect(lines[1]).toMatch(/^EMEA,\d+(\.\d+)?$/)
    await testInfo.attach('export.csv', { body: buffer, contentType: 'text/csv' })
  })

  test('E-15: HTTP 500 and network errors show an error card; retry succeeds', async ({
    page,
    network,
  }, testInfo) => {
    network.use(scenarios.serverError('/api/v1/chart/data', { once: true }))
    await page.goto('/dashboards/web-traffic')
    await expect(page.getByTestId('qd-chart-error')).toHaveCount(1)
    await expect(page.getByTestId('qd-chart-error')).toContainText('Serverfehler (500)')
    await attachStep(page, testInfo, 'server error')
    await page.getByTestId('qd-retry').click()
    await expect(page.getByTestId('qd-chart-error')).toHaveCount(0)
    await expect(page.getByTestId('qd-viz-line')).toBeVisible()
    await expect(page.getByTestId('qd-viz-bar')).toBeVisible()

    network.use(scenarios.networkError('/api/v1/chart/data', { once: true }))
    await page.getByTestId('qd-item-chart-9').getByTestId('qd-item-menu').click()
    await page.getByTestId('qd-item-reload').click()
    await expect(page.getByTestId('qd-chart-error')).toContainText('Netzwerkfehler')
    await attachStep(page, testInfo, 'network error')
    await page.getByTestId('qd-retry').click()
    await expect(page.getByTestId('qd-chart-error')).toHaveCount(0)
    await expect(page.getByTestId('qd-viz-line')).toBeVisible()
  })
})
